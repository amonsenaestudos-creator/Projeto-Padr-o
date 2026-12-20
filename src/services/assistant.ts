import type { Assignment, EventItem, HabitWithLogs, Note, ProjectWithDetails, SubjectWithData, Task, TaskCategory, TaskWithSubtasks } from '@/types';
import type { FinanceGoal, FinanceTx, JournalEntry, LearningTrack, LeisureItem, Skill } from '@/services/life';
import { computeAverage } from '@/services/academics';
import { isAssignmentDone } from '@/services/assignments';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { isScheduledOn } from '@/services/habits';
import { addDaysISO } from '@/services/smartPlanner';
import { formatDateBR, todayISO } from '@/utils/date';
import { categoryLabel } from '@/utils/labels';
import { buildOrganizerBrief } from '@/services/organizer';

/**
 * Cérebro do assistente e do captador rápido.
 *
 * Duas partes:
 * 1. `answerQuestion`, responde perguntas usando só os dados locais.
 * 2. `parseTaskText` / `detectIntent`, entende frases naturais e transforma em
 *    ações ("estudar matemática amanhã às 15h" vira tarefa com data e hora).
 *
 * Sem rede, sem IA externa: regras previsíveis, testáveis e privadas.
 */

/* ============================== Tipos ================================== */

export type AssistantIntent =
  | 'greeting'
  | 'priorities'
  | 'organize'
  | 'overdue'
  | 'today'
  | 'tomorrow'
  | 'week'
  | 'grades'
  | 'assignments'
  | 'habits'
  | 'notes'
  | 'finance'
  | 'learning'
  | 'leisure'
  | 'journal'
  | 'projects'
  | 'workout'
  | 'glowup'
  | 'search'
  | 'help'
  | 'create_task'
  | 'complete_task'
  | 'postpone_task'
  | 'note_to_task'
  | 'unknown';

export interface AssistantSnapshot {
  tasks: TaskWithSubtasks[];
  events: EventItem[];
  subjects: SubjectWithData[];
  assignments: Assignment[];
  habits: HabitWithLogs[];
  notes: Note[];
  projects: ProjectWithDetails[];
  finance: FinanceTx[];
  goals: FinanceGoal[];
  tracks: LearningTrack[];
  skills: Skill[];
  leisure: LeisureItem[];
  journal: JournalEntry[];
  /** Data de referência (padrão: hoje). */
  today?: string;
}

export interface AssistantReply {
  intent: AssistantIntent;
  text: string;
}

export interface ParsedTask {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Task['priority'];
  category: TaskCategory;
  estimatedMinutes: number | null;
  /** O que foi reconhecido na frase (para mostrar ao usuário). */
  recognized: {
    date?: string;
    time?: string;
    priority?: string;
    duration?: string;
  };
}

/* ============================ Utilidades =============================== */

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function isoFromDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dateFromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** "hoje", "amanhã", "quarta, 24/12". */
export function humanDate(iso: string, today = todayISO()): string {
  if (iso === today) return 'hoje';
  if (iso === addDaysISO(today, 1)) return 'amanhã';
  if (iso === addDaysISO(today, -1)) return 'ontem';
  const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(dateFromISO(iso)).replace('.', '');
  return `${weekday}, ${formatDateBR(iso)}`;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0, segunda: 1, 'segunda-feira': 1, terca: 2, 'terca-feira': 2, quarta: 3, 'quarta-feira': 3,
  quinta: 4, 'quinta-feira': 4, sexta: 5, 'sexta-feira': 5, sabado: 6,
};

/* ========================= Captura em linguagem natural ================= */

const PREFIX = /^\s*(?:nova\s+tarefa|criar\s+tarefa|criar|adicionar\s+tarefa|adicionar|adiciona|anotar|anota|lembrar\s+de|lembra\s+de|me\s+lembra\s+de|lembrete(?:\s+de)?|capturar)\s*[:,]?\s*/i;

/* Fronteiras à prova de acento: \b do JS trata "ã" como não-letra. */
const LB = '(?<![\\wÀ-ÿ])';
const RB = '(?![\\wÀ-ÿ])';
const re = (body: string) => new RegExp(LB + body + RB, 'i');

const PRIORITY_WORDS: Array<{ re: RegExp; value: Task['priority']; label: string }> = [
  { re: re('(?:urgente|urg[êe]ncia|pra\\s+ontem)'), value: 'urgent', label: 'urgente' },
  { re: re('(?:prioridade\\s+alta|importante|muito\\s+importante)'), value: 'high', label: 'alta' },
  { re: re('(?:prioridade\\s+baixa|pode\\s+esperar|tranquilo|leve)'), value: 'low', label: 'baixa' },
];

const CATEGORY_HINTS: Array<{ re: RegExp; value: TaskCategory }> = [
  { re: /\b(?:prova|estudar|estudo|resumo|leitura|matematica|fisica|quimica|biologia|historia|geografia|redacao|ingles|faculdade|aula)\b/i, value: 'study' },
  { re: /\b(?:escola|colegio|suap|trabalho\s+escolar|apresentacao|seminario)\b/i, value: 'school' },
  { re: /\b(?:treino|academia|corrida|caminhada|alongar|musculacao|exercicio)\b/i, value: 'workout' },
  { re: /\b(?:casa|lavar|limpar|mercado|compras|arrumar|louca|roupa)\b/i, value: 'home' },
];

function guessCategory(title: string): TaskCategory {
  const clean = normalize(title);
  return CATEGORY_HINTS.find((c) => c.re.test(clean))?.value ?? 'personal';
}

/** Extrai data, hora, prioridade e duração de uma frase, e devolve o título limpo. */
export function parseTaskText(raw: string, today = todayISO()): ParsedTask {
  let text = ` ${raw.trim()} `;
  const recognized: ParsedTask['recognized'] = {};

  const strip = (pattern: RegExp, onMatch: (m: RegExpMatchArray) => void) => {
    text = text.replace(pattern, (...args) => {
      onMatch(args as unknown as RegExpMatchArray);
      return ' ';
    });
  };

  text = text.replace(PREFIX, ' ');

  let dueDate: string | null = null;
  const setDate = (iso: string, label?: string) => {
    if (!dueDate) {
      dueDate = iso;
      recognized.date = label ?? humanDate(iso, today);
    }
  };

  // Datas por palavra
  strip(re('depois\\s+de\\s+amanh[ãa]'), () => setDate(addDaysISO(today, 2), 'depois de amanhã'));
  strip(re('amanh[ãa]'), () => setDate(addDaysISO(today, 1), 'amanhã'));
  strip(re('(?:hoje|hj)'), () => setDate(today, 'hoje'));
  strip(re('semana\\s+que\\s+vem'), () => setDate(addDaysISO(today, 7), 'semana que vem'));
  strip(re('em\\s+(\\d{1,2})\\s+dias?'), (m) => setDate(addDaysISO(today, Number(m[1])), `em ${Number(m[1])} dia(s)`));

  // dd/mm ou dd/mm/aaaa
  strip(re('(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?'), (m) => {
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (day < 1 || day > 31 || month < 1 || month > 12) return;
    const yearRaw = m[3] ? Number(m[3]) : dateFromISO(today).getFullYear();
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    const candidate = new Date(year, month - 1, day);
    if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1 || candidate.getDate() !== day) return;
    setDate(isoFromDate(candidate));
  });

  // Dia do mês: "dia 24"
  strip(re('dia\\s+(\\d{1,2})'), (m) => {
    const day = Number(m[1]);
    if (day < 1 || day > 31) return;
    const base = dateFromISO(today);
    const candidate = new Date(base.getFullYear(), base.getMonth(), day);
    if (candidate.getDate() !== day) return;
    let iso = isoFromDate(candidate);
    if (iso < today) {
      const nextMonth = new Date(base.getFullYear(), base.getMonth() + 1, day);
      if (nextMonth.getDate() !== day) return;
      iso = isoFromDate(nextMonth);
    }
    setDate(iso);
  });

  // Dias da semana ("quarta", "próxima sexta")
  strip(re('(pr[óo]xima\\s+)?(domingo|segunda(?:-feira)?|ter[cç]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[áa]bado)'), (m) => {
    const key = normalize(m[2] ?? '');
    const target = WEEKDAYS[key];
    if (target === undefined) return;
    const base = dateFromISO(today);
    let delta = (target - base.getDay() + 7) % 7;
    if (delta === 0) delta = m[1] ? 7 : 0;
    setDate(addDaysISO(today, delta));
  });

  // Hora
  let dueTime: string | null = null;
  const setTime = (hour: number, minute = 0, period?: string) => {
    if (dueTime) return;
    let h = hour;
    if (h > 23 || minute > 59) return;
    const p = normalize(period ?? '');
    if ((p.startsWith('tarde') || p.startsWith('noite')) && h < 12) h += 12;
    dueTime = `${pad(h)}:${pad(minute)}`;
    recognized.time = dueTime;
  };

  strip(re('meio[- ]dia'), () => setTime(12, 0));
  strip(re('meia[- ]noite'), () => setTime(0, 0));
  strip(re('(?:[àa]s)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*h?\\s*(?:da\\s+)?(manh[ãa]|tarde|noite)?'), (m) => {
    setTime(Number(m[1]), m[2] ? Number(m[2]) : 0, m[3]);
  });
  strip(re('(\\d{1,2})\\s*h(\\d{2})?'), (m) => setTime(Number(m[1]), m[2] ? Number(m[2]) : 0));
  strip(re('(\\d{1,2}):(\\d{2})'), (m) => setTime(Number(m[1]), Number(m[2])));

  // Duração
  let estimatedMinutes: number | null = null;
  strip(re('(?:por\\s+|durante\\s+)?(\\d{1,3})\\s*(?:min|mins|minutos?)'), (m) => {
    const min = Number(m[1]);
    if (min > 0 && min <= 720) {
      estimatedMinutes = min;
      recognized.duration = `${min} min`;
    }
  });

  // Prioridade
  let priority: Task['priority'] = 'medium';
  for (const hint of PRIORITY_WORDS) {
    if (!hint.re.test(text)) continue;
    priority = hint.value;
    recognized.priority = hint.label;
    text = text.replace(hint.re, ' ');
  }

  // Limpeza do título: conectores soltos nas pontas não viram tarefa.
  const leading = new RegExp(`^\\s*(?:de|do|da|para|pra|sobre|em|no|na|com|[àa]s?)\\s+`, 'i');
  const trailing = new RegExp(`\\s+(?:de|do|da|para|pra|sobre|em|no|na|com|[àa]s?)$`, 'i');
  let title = text.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4; i += 1) {
    const before = title;
    title = title
      .replace(/^[\s,;:\-–—]+/, '')
      .replace(/[\s,;:\-–—]+$/, '')
      .replace(leading, '')
      .replace(trailing, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (title === before) break;
  }

  const finalTitle = title.length > 0 ? title.charAt(0).toUpperCase() + title.slice(1) : 'Nova tarefa';

  return {
    title: finalTitle.slice(0, 120),
    dueDate,
    dueTime,
    priority,
    category: guessCategory(finalTitle),
    estimatedMinutes,
    recognized,
  };
}

/** Resumo humano do que o app entendeu: "amanhã (24/12), 15:00 · prioridade alta". */
export function describeParsed(parsed: ParsedTask, today = todayISO()): string {
  const parts: string[] = [];
  if (parsed.dueDate) parts.push(`${humanDate(parsed.dueDate, today)} (${formatDateBR(parsed.dueDate)})`);
  if (parsed.dueTime) parts.push(`às ${parsed.dueTime}`);
  if (parsed.estimatedMinutes) parts.push(`~${parsed.estimatedMinutes} min`);
  if (parsed.priority !== 'medium') parts.push(`prioridade ${parsed.priority === 'urgent' ? 'urgente' : parsed.priority === 'high' ? 'alta' : 'baixa'}`);
  return parts.join(' · ');
}

/* ========================= Detecção de intenção ========================= */

const ACTION_CREATE = /^(?:nova\s+tarefa|criar\s+tarefa|criar|adicionar\s+tarefa|adicionar|adiciona|anota(?:r)?|lembrar\s+de|lembra\s+de|me\s+lembra\s+de|lembrete)(?:\s+|$)/i;
const ACTION_COMPLETE = /^(?:concluir|conclui|finalizar|finaliza|feito|terminei|marcar\s+como\s+(?:feita|concluida))(?:\s+|$)/i;
const ACTION_POSTPONE = /^(?:adiar|adia|empurrar|empurra|deixa\s+(?:pra|para))(?:\s+|$)/i;
const ACTION_NOTE_TO_TASK = /^(?:transform(?:ar|a)|convert(?:er|e)|pass(?:ar|a))\s+(?:a\s+|minha\s+)?(?:anotacao|nota)\b|^(?:criar|nova)\s+tarefa\s+(?:a\s+partir\s+)?(?:da|de)\s+(?:anotacao|nota)\b|^tarefa\s+(?:a\s+partir\s+)?(?:da|de)\s+(?:anotacao|nota)\b/i;

/** Texto da anotação citada em “transformar a anotação X em tarefa”. */
export function noteTarget(raw: string): string {
  return raw
    .replace(ACTION_NOTE_TO_TASK, '')
    .replace(/\b(?:em|numa|em uma)\s+tarefa\b.*$/i, '')
    .replace(/[?!.]+$/, '')
    .trim();
}

export interface NoteResolution {
  status: 'found' | 'ambiguous' | 'not_found' | 'empty_query';
  note: Note | null;
  candidates: Note[];
}

/** Resolve qual anotação o usuário quis dizer, sem escolher no chute quando há empate. */
export function resolveNoteTarget(notes: Note[], query: string): NoteResolution {
  const q = normalize(query);
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (words.length === 0) return { status: 'empty_query', note: null, candidates: [] };
  const exact = notes.filter((note) => normalize(note.title) === q);
  if (exact.length === 1) return { status: 'found', note: exact[0]!, candidates: exact };
  if (exact.length > 1) return { status: 'ambiguous', note: null, candidates: exact };
  const scored = notes.map((note) => {
    const title = normalize(note.title);
    const body = normalize(note.content);
    const titleWords = title.split(/[^a-z0-9]+/).filter(Boolean);
    let score = 0;
    for (const word of words) {
      if (title.includes(word)) score += titleWords.includes(word) ? 3 : 2;
      else if (body.includes(word)) score += 1;
    }
    if (title.includes(q) || body.includes(q)) score += 2;
    return { note, score };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score || b.note.updatedAt.localeCompare(a.note.updatedAt));
  if (scored.length === 0) return { status: 'not_found', note: null, candidates: [] };
  const best = scored[0]!;
  const tied = scored.filter((entry) => entry.score === best.score);
  if (tied.length > 1) return { status: 'ambiguous', note: null, candidates: tied.map((entry) => entry.note) };
  return { status: 'found', note: best.note, candidates: [best.note] };
}

export function detectIntent(raw: string): AssistantIntent {
  const q = normalize(raw);
  if (!q) return 'unknown';
  if (ACTION_NOTE_TO_TASK.test(q)) return 'note_to_task';
  if (ACTION_COMPLETE.test(q)) return 'complete_task';
  if (ACTION_POSTPONE.test(q)) return 'postpone_task';
  if (ACTION_CREATE.test(q)) return 'create_task';
  if (/\b(?:organizar|organiza|arrumar|arruma|triagem|montar\s+o\s+dia|planejar)\b/.test(q)) return 'organize';
  if (/\b(?:como\s+(?:faco|usar|funciona)|o\s+que\s+voce\s+(?:faz|sabe)|ajuda|help|comandos)\b/.test(q)) return 'help';
  if (/\b(?:atrasad|vencid|esquec)/.test(q)) return 'overdue';
  if (/\b(?:nota|media|boletim|suap|unidade|avaliac)/.test(q) && !/trabalho/.test(q)) return 'grades';
  if (/\b(?:trabalho|entrega|assignment|prazo)/.test(q)) return 'assignments';
  if (/\b(?:habito|streak|sequencia)/.test(q)) return 'habits';
  if (/\b(?:saldo|gast|dinheiro|financ|orcamento|receita|despesa|meta\s+financ)/.test(q)) return 'finance';
  if (/\b(?:trilha|habilidade|aprender|curso|desenvolvimento|programacao|estudar\s+(?:web|ingles|typescript|javascript))/.test(q)) return 'learning';
  if (/\b(?:lazer|jogo|filme|serie|livro|tedio|sem\s+nada|descans|diversao)/.test(q)) return 'leisure';
  if (/\b(?:diario|humor|energia|como\s+foi\s+meu\s+dia)/.test(q)) return 'journal';
  if (/\b(?:projeto)/.test(q)) return 'projects';
  if (/\b(?:treino|academia|exercicio)/.test(q)) return 'workout';
  if (/\b(?:corte|cabelo|glow|estetica|pele)\b/.test(q)) return 'glowup';
  if (/\b(?:prioriza|foco|comecar|primeiro|por\s+onde)/.test(q)) return 'priorities';
  if (/\bamanha\b/.test(q)) return 'tomorrow';
  if (/\b(?:semana|proximos\s+dias)\b/.test(q)) return 'week';
  if (/\b(?:compromisso|agenda|evento|aula|hoje|dia)\b/.test(q)) return 'today';
  if (/\b(?:buscar|busca|procura|procurar|encontrar|onde\s+esta|ache|acha)\b/.test(q)) return 'search';
  if (/^(?:oi|ola|bom\s+dia|boa\s+tarde|boa\s+noite|eai|e\s+ai|hey)\b/.test(q)) return 'greeting';
  return 'unknown';
}

/** Tira o verbo de comando e devolve só o alvo ("concluir lavar louça" → "lavar louça"). */
export function actionTarget(raw: string): string {
  return raw
    .replace(ACTION_COMPLETE, '')
    .replace(ACTION_POSTPONE, '')
    .replace(PREFIX, '')
    .trim()
    .replace(/[?!.]+$/, '')
    .trim();
}

export interface TaskResolution {
  status: 'found' | 'ambiguous' | 'not_found' | 'empty_query';
  task: TaskWithSubtasks | null;
  /** Quando ambíguo, as tarefas que empataram; quando encontrado, a escolhida. */
  candidates: TaskWithSubtasks[];
}

/**
 * Resolve qual tarefa pendente o usuário quis dizer.
 * - Correspondência exata de título vence sempre.
 * - Empate entre duas ou mais tarefas parecidas = ambíguo (nunca escolhe no chute).
 * - Palavra que aparece em várias tarefas também é ambígua.
 */
export function resolveTaskTarget(tasks: TaskWithSubtasks[], query: string): TaskResolution {
  const q = normalize(query);
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length > 2 || /^\d+$/.test(w));
  if (words.length === 0) return { status: 'empty_query', task: null, candidates: [] };

  const pending = tasks.filter(isTaskPending);
  const exact = pending.filter((task) => normalize(task.title) === q);
  if (exact.length === 1) return { status: 'found', task: exact[0]!, candidates: exact };
  if (exact.length > 1) return { status: 'ambiguous', task: null, candidates: exact };

  const scored = pending.map((task) => {
    const title = normalize(task.title);
    const titleWords = title.split(/[^a-z0-9]+/).filter(Boolean);
    let score = 0;
    let matchedWords = 0;
    for (const w of words) {
      if (!title.includes(w)) continue;
      matchedWords++;
      score += w.length > 4 ? 2 : 1;
      // Bônus quando a palavra inteira coincide com uma palavra do título.
      if (titleWords.includes(w)) score += 0.5;
    }
    // Bônus de frase contida (ex.: "resumo de biologia" dentro do título).
    if (title.includes(q)) score += 1;
    return { task, score, matchedWords };
  }).filter((s) => s.score > 0).sort((a, b) =>
    b.score - a.score ||
    (a.task.dueDate ?? '9999').localeCompare(b.task.dueDate ?? '9999'),
  );

  if (scored.length === 0) return { status: 'not_found', task: null, candidates: [] };
  const best = scored[0]!;
  const tied = scored.filter((s) => s.score === best.score);
  if (tied.length > 1) return { status: 'ambiguous', task: null, candidates: tied.map((s) => s.task) };
  // Consulta curta (uma palavra) que casa com várias tarefas diferentes: melhor perguntar.
  if (words.length === 1 && scored.length > 1 && best.matchedWords === 1) {
    const sameWord = scored.filter((s) => normalize(s.task.title).includes(words[0]!));
    if (sameWord.length > 1) return { status: 'ambiguous', task: null, candidates: sameWord.map((s) => s.task) };
  }
  return { status: 'found', task: best.task, candidates: [best.task] };
}

/** Procura a tarefa pendente que melhor casa com o que foi dito (nula se ambígua). */
export function findTask(tasks: TaskWithSubtasks[], query: string): TaskWithSubtasks | null {
  const res = resolveTaskTarget(tasks, query);
  return res.status === 'found' ? res.task : null;
}

/* ==================== Prévia e confirmação de ações ===================== */

export type AssistantActionIntent = 'create_task' | 'complete_task' | 'postpone_task' | 'note_to_task';

export interface AssistantConfirmPlan {
  kind: 'confirm';
  intent: AssistantActionIntent;
  /** Texto claro do que vai acontecer, mostrado antes de executar. */
  preview: string;
  detail?: string;
  parsed?: ParsedTask;
  task?: TaskWithSubtasks;
  /** Anotação de origem quando a ação é transformar uma anotação em tarefa. */
  note?: Note;
  days?: number;
}

export interface AssistantClarifyPlan {
  kind: 'clarify';
  intent: AssistantActionIntent;
  message: string;
  /** Opções para o usuário escolher quando há mais de uma tarefa parecida. */
  options: TaskWithSubtasks[];
}

export interface AssistantAnswerPlan {
  kind: 'answer';
  reply: AssistantReply;
}

export type AssistantTurnPlan = AssistantConfirmPlan | AssistantClarifyPlan | AssistantAnswerPlan;

/**
 * Planeja a resposta a uma frase: para ações, devolve uma prévia que precisa
 * de confirmação; em ambiguidade, pede esclarecimento em vez de adivinhar.
 * Não altera nenhum dado.
 */
export function planAssistantTurn(raw: string, snapshot: AssistantSnapshot): AssistantTurnPlan {
  const clean = raw.trim();
  const today = snapshot.today ?? todayISO();
  const intent = detectIntent(clean);
  if (intent === 'note_to_task') {
    const query = noteTarget(clean);
    const resolution = resolveNoteTarget(snapshot.notes, query);
    if (resolution.status === 'found' && resolution.note) {
      const note = resolution.note;
      return {
        kind: 'confirm', intent, note,
        preview: `Criar a tarefa “${note.title}” a partir da anotação`,
        detail: `A tarefa nasce com o título da anotação e vence hoje. A anotação continua intacta; você pode desfazer depois.`,
      };
    }
    const titles = snapshot.notes.slice(0, 5).map((note) => `“${note.title}”`).join(' • ');
    const message = resolution.status === 'ambiguous'
      ? `Mais de uma anotação combina com “${query}”: ${resolution.candidates.slice(0, 4).map((note) => `“${note.title}”`).join(' • ')}. Qual delas?`
      : snapshot.notes.length === 0
        ? 'Você ainda não tem anotações para transformar em tarefa.'
        : `Não achei a anotação${query ? ` “${query}”` : ''}. Suas anotações: ${titles}. Diga “transformar a anotação [título] em tarefa”.`;
    return { kind: 'clarify', intent, options: [], message };
  }
  if (intent !== 'create_task' && intent !== 'complete_task' && intent !== 'postpone_task') {
    return { kind: 'answer', reply: answerQuestion(clean, snapshot) };
  }

  const target = actionTarget(clean);
  if (!target) {
    if (intent === 'create_task') {
      return {
        kind: 'clarify', intent, options: [],
        message: 'O que você quer adicionar? Exemplo: “adicionar pagar boleto amanhã às 9h”.',
      };
    }
    const pending = snapshot.tasks.filter(isTaskPending);
    return {
      kind: 'clarify', intent,
      message: intent === 'complete_task'
        ? 'Qual tarefa você quer concluir? Diga o nome dela. Exemplo: “concluir lavar louça”.'
        : 'Qual tarefa você quer adiar? Diga o nome dela. Exemplo: “adiar resumo de biologia”.',
      options: pending.slice(0, 5),
    };
  }

  if (intent === 'create_task') {
    const parsed = parseTaskText(target, today);
    if (parsed.title === 'Nova tarefa' && !parsed.dueDate && !parsed.dueTime) {
      return {
        kind: 'clarify', intent, options: [],
        message: 'Escreva o que precisa ser feito. Exemplo: “adicionar estudar matemática amanhã às 15h”.',
      };
    }
    const when = describeParsed(parsed, today);
    return {
      kind: 'confirm', intent, parsed,
      preview: `Criar a tarefa “${parsed.title}”`,
      detail: [when, parsed.category ? `categoria ${categoryLabel(parsed.category)}` : ''].filter(Boolean).join(' · ')
        || 'Sem prazo definido, entra em Tarefas para hoje.',
    };
  }

  const res = resolveTaskTarget(snapshot.tasks, target);
  if (res.status === 'empty_query') {
    return {
      kind: 'clarify', intent, options: snapshot.tasks.filter(isTaskPending).slice(0, 5),
      message: `Diga o nome da tarefa que você quer ${intent === 'complete_task' ? 'concluir' : 'adiar'}.`,
    };
  }
  if (res.status === 'not_found') {
    const pending = snapshot.tasks.filter(isTaskPending);
    return {
      kind: 'clarify', intent, options: pending.slice(0, 5),
      message: pending.length
        ? `Não achei “${target}” nas tarefas pendentes. Você tem: ${pending.slice(0, 5).map((t) => t.title).join(' • ')}.`
        : `Não achei “${target}” e não há tarefas pendentes agora.`,
    };
  }
  if (res.status === 'ambiguous') {
    return {
      kind: 'clarify', intent, options: res.candidates.slice(0, 6),
      message: `Mais de uma tarefa combina com “${target}”. Qual delas?`,
    };
  }

  const task = res.task!;
  if (intent === 'complete_task') {
    return {
      kind: 'confirm', intent, task,
      preview: `Concluir a tarefa “${task.title}”`,
      detail: [
        task.dueDate ? `Prazo ${formatDateBR(task.dueDate)}${task.dueTime ? ` às ${task.dueTime.slice(0, 5)}` : ''}` : 'Sem prazo',
        task.repeatRule !== 'none' ? 'É recorrente: a próxima ocorrência será criada' : '',
      ].filter(Boolean).join(' · '),
    };
  }
  const nextDate = addDaysISO(today, 1);
  return {
    kind: 'confirm', intent, task, days: 1,
    preview: `Adiar a tarefa “${task.title}” para amanhã (${formatDateBR(nextDate)})`,
    detail: [
      task.dueDate ? `Prazo atual ${formatDateBR(task.dueDate)}` : 'Sem prazo atual',
      task.priority === 'urgent' || task.priority === 'high' ? `prioridade ${task.priority === 'urgent' ? 'urgente' : 'alta'}` : '',
    ].filter(Boolean).join(' · '),
  };
}

/* ============================ Respostas ================================= */

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function listOf(items: string[], max = 5): string {
  return items.slice(0, max).join('; ') + (items.length > max ? `; e mais ${items.length - max}.` : '.');
}

function priorityReason(task: TaskWithSubtasks, today: string): string | null {
  if (isTaskOverdue(task, today)) return 'atrasada';
  if (task.dueDate === today) return 'é para hoje';
  if (task.priority === 'urgent') return 'marcada como urgente';
  if (task.priority === 'high') return 'prioridade alta';
  return null;
}

/** Responde perguntas sobre a rotina com os dados locais. */
export function answerQuestion(raw: string, snapshot: AssistantSnapshot): AssistantReply {
  const {
    tasks, events, subjects, assignments, habits, notes, projects,
    finance, goals, tracks, skills, leisure, journal,
  } = snapshot;
  const today = snapshot.today ?? todayISO();
  const q = normalize(raw);
  const intent = detectIntent(raw);
  const reply = (text: string, override?: AssistantIntent): AssistantReply => ({ intent: override ?? intent, text });

  const pending = tasks.filter(isTaskPending);
  const todayTasks = pending.filter((t) => t.dueDate === today);
  const overdue = pending.filter((t) => isTaskOverdue(t, today));
  const tomorrow = addDaysISO(today, 1);
  const tomorrowTasks = pending.filter((t) => t.dueDate === tomorrow);
  const todayEvents = events.filter((e) => e.startDate === today).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
  const tomorrowEvents = events.filter((e) => e.startDate === tomorrow).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
  const nextEvents = [...events].filter((e) => e.startDate >= today)
    .sort((a, b) => (a.startDate + (a.startTime ?? '')).localeCompare(b.startDate + (b.startTime ?? '')))
    .slice(0, 4);
  const openAssignments = assignments.filter((a) => !isAssignmentDone(a));
  const dueSoon = openAssignments
    .filter((a) => a.dueDate && a.dueDate >= today && a.dueDate <= addDaysISO(today, 7))
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));

  switch (intent) {
    case 'greeting': {
      const next = [...todayTasks].sort((a, b) => (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'))[0];
      const parts = [`Hoje é ${formatDateBR(today)}.`];
      if (pending.length) parts.push(`Você tem ${pending.length} tarefa(s) pendente(s), ${todayTasks.length} para hoje e ${todayEvents.length} compromisso(s).`);
      else parts.push(`${todayEvents.length} compromisso(s) hoje e nenhuma tarefa pendente.`);
      if (overdue.length) parts.push(`${overdue.length} está(o) atrasada(s).`);
      if (next) parts.push(`Se quiser começar por algo: “${next.title}”${next.dueTime ? ` às ${next.dueTime.slice(0, 5)}` : ''}.`);
      return reply(parts.join(' '));
    }

    case 'overdue': {
      if (overdue.length === 0) return reply('Nenhuma tarefa atrasada agora. Sua lista está em dia, bom momento para adiantar algo leve ou descansar.');
      const sorted = [...overdue].sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
      return reply(`Você tem ${overdue.length} tarefa(s) atrasada(s): ${listOf(sorted.map((t) => `${t.title} (prazo ${t.dueDate ? formatDateBR(t.dueDate) : 'sem data'})`))} Posso adiar ou concluir: diga “concluir ${sorted[0]!.title}” ou “adiar ${sorted[0]!.title}”.`);
    }

    case 'grades': {
      if (subjects.length === 0) return reply('Ainda não há disciplinas cadastradas. Em Estudos você pode lançar as 3 unidades, 3 avaliações por unidade e acompanhar a média.');
      const rows = subjects.filter((s) => s.status !== 'archived').map((s) => {
        const avg = computeAverage(s);
        return `${s.name}: ${avg.value === null ? 'sem notas' : avg.label}`;
      });
      const worst = subjects.filter((s) => s.status !== 'archived')
        .map((s) => ({ s, avg: computeAverage(s) }))
        .filter((x) => x.avg.value !== null)
        .sort((a, b) => (a.avg.value ?? 0) - (b.avg.value ?? 0))[0];
      let text = `Suas médias atuais: ${listOf(rows, 6)} As notas oficiais continuam no SUAP.`;
      if (worst) text += ` Atenção maior em ${worst.s.name} (${worst.avg.label}).`;
      return reply(text);
    }

    case 'assignments': {
      if (openAssignments.length === 0) return reply('Nenhum trabalho em aberto. Se tiver algo novo, cadastre em Trabalhos ou capture na Caixa de entrada.');
      const text = `Trabalhos em aberto: ${listOf(openAssignments.map((a) => `${a.title}${a.dueDate ? ` (${formatDateBR(a.dueDate)})` : ''}`))}${dueSoon.length ? ` Destaque: ${dueSoon.length} entrega(s) nos próximos 7 dias.` : ''}`;
      return reply(text);
    }

    case 'habits': {
      const todayHabits = habits.filter((h) => h.active && isScheduledOn(h, today));
      const done = todayHabits.filter((h) => h.logs.some((l) => l.completed && l.date === today));
      if (todayHabits.length === 0) return reply('Nenhum hábito programado para hoje. Você pode criar ou ajustar hábitos em Hábitos.');
      return reply(`Hábitos de hoje: ${done.length}/${todayHabits.length} concluído(s). ${todayHabits.map((h) => `${h.name}${done.some((d) => d.id === h.id) ? ' (feito)' : ''}`).join(' • ')}. Sem cobrança: o importante é retomar.`);
    }

    case 'today': {
      const parts: string[] = [];
      if (todayEvents.length) parts.push(`Hoje: ${todayEvents.map((e) => `${e.title}${e.startTime ? ` às ${e.startTime.slice(0, 5)}` : ''}`).join(' • ')}.`);
      else parts.push('Hoje não há compromissos registrados.');
      if (todayTasks.length) parts.push(`Tarefas para hoje: ${todayTasks.map((t) => t.title).join(' • ')}.`);
      if (nextEvents.length) parts.push(`Próximos: ${nextEvents.map((e) => `${e.title} (${formatDateBR(e.startDate)})`).join(' • ')}.`);
      return reply(parts.join(' '));
    }

    case 'tomorrow': {
      const parts: string[] = [];
      if (tomorrowEvents.length) parts.push(`Amanhã (${formatDateBR(tomorrow)}) você tem: ${tomorrowEvents.map((e) => `${e.title}${e.startTime ? ` às ${e.startTime.slice(0, 5)}` : ''}`).join(' • ')}.`);
      else parts.push(`Amanhã (${formatDateBR(tomorrow)}) não há compromissos registrados.`);
      if (tomorrowTasks.length) parts.push(`Tarefas com prazo amanhã: ${tomorrowTasks.map((t) => t.title).join(' • ')}.`);
      if (overdue.length) parts.push(`Antes disso, ${overdue.length} tarefa(s) seguem atrasada(s).`);
      return reply(parts.join(' '));
    }

    case 'week': {
      const horizon = addDaysISO(today, 7);
      const eventsWeek = events.filter((e) => e.startDate >= today && e.startDate <= horizon).sort((a, b) => (a.startDate + (a.startTime ?? '')).localeCompare(b.startDate + (b.startTime ?? '')));
      const tasksWeek = pending.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= horizon).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
      if (eventsWeek.length === 0 && tasksWeek.length === 0) return reply('Os próximos 7 dias estão livres. Bom momento para planejar algo leve em Planejamento.');
      const parts: string[] = [];
      if (tasksWeek.length) parts.push(`Prazos nos próximos 7 dias: ${listOf(tasksWeek.map((t) => `${t.title} (${formatDateBR(t.dueDate!)})`), 6)}`);
      if (eventsWeek.length) parts.push(`Compromissos: ${listOf(eventsWeek.map((e) => `${e.title} (${formatDateBR(e.startDate)})`), 6)}`);
      if (dueSoon.length) parts.push(`Entregas de trabalhos: ${listOf(dueSoon.map((a) => a.title), 4)}`);
      return reply(parts.join(' '));
    }

    case 'notes': {
      if (notes.length === 0) return reply('Nenhuma anotação salva ainda. A Caixa de entrada é ótima para guardar ideias rapidamente.');
      return reply(`Você tem ${notes.length} anotação(ões). Recentes: ${listOf(notes.slice(0, 4).map((n) => n.title))}`);
    }

    case 'finance': {
      if (finance.length === 0) return reply('Ainda não há movimentações em Finanças. Registre receitas e gastos manualmente e o saldo será calculado sozinho, sem banco conectado.');
      const income = finance.filter((f) => f.type === 'income').reduce((s, f) => s + f.amount, 0);
      const expense = finance.filter((f) => f.type === 'expense').reduce((s, f) => s + f.amount, 0);
      const month = today.slice(0, 7);
      const monthExpense = finance.filter((f) => f.type === 'expense' && f.date.startsWith(month)).reduce((s, f) => s + f.amount, 0);
      const top = [...finance].filter((f) => f.type === 'expense').sort((a, b) => b.amount - a.amount)[0];
      let msg = `Seu saldo pelas movimentações é ${brl(income - expense)}: receitas ${brl(income)} e gastos ${brl(expense)}. Neste mês você gastou ${brl(monthExpense)}${top ? `; maior gasto: ${top.description} (${brl(top.amount)})` : ''}.`;
      if (goals.length > 0) msg += ` Metas financeiras: ${listOf(goals.map((g) => `${g.name} (${Math.round((g.saved / (g.target || 1)) * 100)}%)`), 3)}`;
      return reply(msg);
    }

    case 'learning': {
      const active = tracks.filter((t) => t.status !== 'done');
      const parts: string[] = [];
      if (active.length === 0) parts.push('Nenhuma trilha em andamento. Em Desenvolvimento você cria trilhas com etapas pequenas (ex.: HTML, JavaScript, TypeScript) e registra minutos de estudo.');
      else parts.push(`Trilhas em andamento: ${listOf(active.map((t) => {
        const done = t.steps.filter((s) => s.completed).length;
        const next = t.steps.find((s) => !s.completed);
        return `${t.title} (${done}/${t.steps.length} etapas${next ? `, próxima: ${next.title}` : ''})`;
      }), 4)}`);
      if (skills.length > 0) parts.push(`Habilidades: ${listOf(skills.map((s) => `${s.name} (nível ${s.level}/5)`), 5)}`);
      parts.push('O progresso vem das etapas concluídas, sem meta inventada.');
      return reply(parts.join(' '));
    }

    case 'leisure': {
      const wishlist = leisure.filter((l) => l.status !== 'done');
      if (wishlist.length === 0) return reply('Sua lista de lazer está vazia. Em Lazer você guarda jogos, filmes, livros, lugares e atividades; quando não tiver nada para fazer, usa o botão “Sortear ideia”.');
      return reply(`Para o tempo livre (${wishlist.length} ideia(s) na lista): ${listOf(wishlist.map((l) => `${l.title} [${l.kind}]`), 5)} Abra Lazer e toque em “Sortear ideia” se quiser escolher sem pensar.`);
    }

    case 'journal': {
      if (journal.length === 0) return reply('Seu diário ainda está vazio. Em Diário você registra humor, energia (1 a 5) e um texto livre, sem certo ou errado.');
      const last = [...journal].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0]!;
      return reply(`Você tem ${journal.length} registro(s) no diário. Último: ${formatDateBR(last.date)} • humor ${last.mood} • energia ${last.energy}/5${last.date === today ? ' (hoje)' : ''}. Abra Diário para escrever como foi hoje.`);
    }

    case 'projects': {
      const active = projects.filter((p) => p.status === 'active');
      if (active.length === 0) return reply('Nenhum projeto ativo no momento. Em Projetos você transforma objetivos em etapas e tarefas, com visão em lista ou quadro.');
      return reply(`Projetos ativos: ${listOf(active.map((p) => {
        const next = p.steps.find((s) => !s.completed);
        return `${p.name} (${p.steps.filter((s) => s.completed).length}/${p.steps.length} etapas${next ? `, próxima: ${next.title}` : ''})`;
      }), 4)}`);
    }

    case 'workout':
      return reply('Seus treinos ficam em Treinos, com exercícios e histórico de sessões. O app não recomenda aumentar carga automaticamente, registre o que você fez e evolua com segurança.');

    case 'glowup':
      return reply('A área Glow Up organiza cortes de cabelo, formato do rosto, rotina de pele e próximos cuidados. Toque em Glow Up no menu para montar seu plano.');

    case 'organize': {
      const brief = buildOrganizerBrief(snapshot);
      if (brief.suggestions.length === 0) {
        return reply(`${brief.headline} Quando surgir algo novo, capture em “Capturar” ou peça “adicionar …”.`);
      }
      const lines = brief.suggestions.slice(0, 4).map((s, i) =>
        `${i + 1}) ${s.title}: ${s.reason}${s.ask ? ` Se quiser, diga “${s.ask}”.` : ''}`);
      return reply(`${brief.headline} ${lines.join(' ')} Nada foi alterado ainda: eu só ajo depois da sua confirmação.`);
    }

    case 'priorities': {
      const ranked = pending
        .filter((t) => t.dueDate && t.dueDate <= addDaysISO(today, 1))
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'));
      if (ranked.length === 0) {
        const small = [...pending].sort((a, b) => (a.estimatedMinutes ?? 999) - (b.estimatedMinutes ?? 999))[0];
        return reply(small
          ? `Sem prazos imediatos. Sugestão: “${small.title}”${small.estimatedMinutes ? ` (~${small.estimatedMinutes} min)` : ''} para criar embalo.`
          : 'Sem prazos imediatos e nenhuma tarefa pendente. Aproveite para descansar ou capturar uma ideia.');
      }
      const lines = ranked.slice(0, 3).map((t, i) => {
        const reason = priorityReason(t, today);
        return `${i + 1}. ${t.title}${reason ? `, ${reason}` : ''}`;
      });
      return reply(`Minha ordem sugerida: ${lines.join(' • ')}. Comece pela mais curta se estiver sem energia.`);
    }

    case 'search': {
      const term = raw.replace(/^.*?(?:buscar|busca|procura(?:r)?|encontrar|onde\s+esta|ache|acha)\s*/i, '').trim();
      if (!term) return reply('O que você quer encontrar? Exemplo: “buscar matemática”.');
      const needle = normalize(term);
      const found = tasks.filter((t) => normalize(t.title).includes(needle));
      const elsewhere = searchEverything(term, snapshot).filter((label) => !label.startsWith('Tarefa:'));
      if (found.length === 0 && elsewhere.length === 0) {
        return reply(`Não achei nada com “${term}” nas tarefas, anotações, projetos, trabalhos, disciplinas ou compromissos deste aparelho. Posso criar uma tarefa: diga “adicionar ${term}”.`);
      }
      const parts: string[] = [];
      if (found.length > 0) parts.push(`${found.length} tarefa(s): ${listOf(found.map((t) => `${t.title}${t.dueDate ? ` (${formatDateBR(t.dueDate)})` : ''}, ${t.status === 'completed' ? 'concluída' : 'pendente'}`), 6)}`);
      if (elsewhere.length > 0) parts.push(`também neste aparelho: ${listOf(elsewhere, 5)}`);
      return reply(`Encontrei ${parts.join('; ')}.`);
    }

    case 'help':
      return reply('Pergunte do seu jeito, eu leio só os dados deste aparelho. Exemplos: “o que tenho hoje?”, “e amanhã?”, “organizar meu dia”, “tarefas atrasadas”, “como estão minhas notas?”, “quanto gastei este mês?”. E dá para agir: “adicionar estudar matemática amanhã às 15h”, “concluir lavar louça”, “adiar resumo de biologia”, “transformar a anotação [título] em tarefa”. Nada é alterado sem a sua confirmação, e toda ação pode ser desfeita.');

    default: {
      // Sem intenção clara: tenta achar uma tarefa parecida e depois procura no resto do acervo local.
      const guess = findTask(tasks, raw);
      if (guess) {
        return reply(`Não entendi se é pergunta ou ação. Se for sobre “${guess.title}” (${guess.dueDate ? formatDateBR(guess.dueDate) : 'sem prazo'}), posso concluir ou adiar. Se for uma tarefa nova, diga “adicionar ${raw.trim()}”.`, 'unknown');
      }
      const found = searchEverything(raw, snapshot);
      if (found.length > 0) {
        return reply(`Achei relacionado a isso: ${listOf(found, 5)} Para agir, diga “adicionar …”, “concluir …” ou “organizar meu dia”.`, 'unknown');
      }
      return reply('Ainda não peguei essa. Tente algo como “o que tenho hoje?”, “organizar meu dia”, “tarefas atrasadas”, “como estão minhas notas?” ou “adicionar pagar boleto amanhã”.', 'unknown');
    }
  }
}

/** Procura o assunto em tarefas, notas, projetos, trabalhos, disciplinas e eventos (só leitura). */
export function searchEverything(raw: string, snapshot: AssistantSnapshot): string[] {
  const STOP = new Set(['para', 'com', 'sem', 'uma', 'umas', 'uns', 'dos', 'das', 'que', 'por', 'sobre', 'meu', 'minha', 'meus', 'minhas', 'onde', 'esta', 'estao', 'tem', 'tenho']);
  const tokens = normalize(raw).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
  if (tokens.length === 0) return [];
  const { tasks, notes, projects, assignments, subjects, events } = snapshot;
  const candidates: Array<{ label: string; text: string; haystack: string }> = [
    ...tasks.filter(isTaskPending).map((t) => ({ label: 'Tarefa', text: t.title, haystack: normalize(t.title) + ' ' + normalize((t as TaskWithSubtasks & { description?: string }).description ?? '') })),
    ...notes.map((n) => ({ label: 'Nota', text: n.title || 'Sem título', haystack: normalize(`${n.title} ${n.content}`) })),
    ...projects.filter((p) => p.status === 'active').map((p) => ({ label: 'Projeto', text: p.name, haystack: normalize(`${p.name} ${p.description ?? ''}`) })),
    ...assignments.filter((a) => !isAssignmentDone(a)).map((a) => ({ label: 'Trabalho', text: a.title, haystack: normalize(a.title) })),
    ...subjects.filter((s) => s.status !== 'archived').map((s) => ({ label: 'Disciplina', text: s.name, haystack: normalize(s.name) })),
    ...events.map((e) => ({ label: 'Evento', text: e.title, haystack: normalize(`${e.title} ${e.location ?? ''}`) })),
  ];
  return candidates
    .map((c) => {
      const hits = tokens.filter((w) => c.haystack.includes(w));
      const strong = hits.some((w) => w.length >= 4);
      const exact = c.haystack.includes(tokens.join(' '));
      return { c, score: hits.length + (strong ? 2 : 0) + (exact ? 2 : 0), hits: hits.length };
    })
    .filter((x) => x.hits > 0 && x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => `${x.c.label}: “${x.c.text}”`);
}

/** Sugestões iniciais que mudam conforme o momento do usuário. */
export function suggestionsFor(snapshot: AssistantSnapshot): string[] {
  const today = snapshot.today ?? todayISO();
  const pending = snapshot.tasks.filter(isTaskPending);
  const overdue = pending.filter((t) => isTaskOverdue(t, today));
  const brief = buildOrganizerBrief(snapshot);
  const base = ['O que tenho hoje?', 'E amanhã?', 'Como estão minhas notas?'];
  if (overdue.length > 0) base.unshift('Tarefas atrasadas');
  if (brief.suggestions.length > 0) base.unshift('Organizar meu dia');
  if (pending.length > 0) base.push('O que priorizar agora?');
  base.push('Como está meu saldo?');
  return [...new Set(base)].slice(0, 5);
}
