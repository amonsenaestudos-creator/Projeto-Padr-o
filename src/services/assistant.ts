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

import { detectTalk, expandSlang, stripSoftening, talkIntent, talkReply, type TalkContext } from '@/services/assistantTalk';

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
  | 'create_event'
  | 'create_note'
  | 'create_project'
  | 'create_assignment'
  | 'create_finance'
  | 'delete_task'
  | 'delete_note'
  | 'delete_event'
  | 'toggle_habit'
  | 'navigate'
  | 'theme'
  | 'focus'
  | 'overview'
  | 'smalltalk'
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
  /** Nome de quem está usando, para a conversa soar pessoal. */
  userName?: string;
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
  const base = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return expandSlang(base);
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

/* ================= Ações ampliadas: evento, nota, projeto, finanças ======= */

const ACTION_HABIT = /^(?:(?:marcar|concluir|finalizar|cumprir)\s+(?:o\s+)?habito\b|(?:marquei|cumpri)\s+\S|fiz\s+(?:o\s+)?habito\b)/;
const HABIT_VERB_RAW = /^(?:marcar|concluir|finalizar|cumprir|marquei|cumpri|fiz)\s+(?:o\s+)?(?:h[áa]bito\s+)?/i;
const ACTION_CREATE_EVENT = /^(?:agendar|agende|marcar|novo\s+evento|criar\s+(?:um\s+)?evento|adicionar\s+(?:um\s+)?evento|novo\s+compromisso|criar\s+(?:um\s+)?compromisso|adicionar\s+(?:um\s+)?compromisso)\b/;
const EVENT_VERB_RAW = /^(?:agendar|agende|marcar|novo\s+evento|criar\s+(?:um\s+)?evento|adicionar\s+(?:um\s+)?evento|novo\s+compromisso|criar\s+(?:um\s+)?compromisso|adicionar\s+(?:um\s+)?compromisso)\s*[:,]?\s*/i;
const ACTION_CREATE_NOTE = /^(?:nova\s+nota|criar\s+(?:uma\s+)?nota|criar\s+(?:uma\s+)?anotacao|nova\s+anotacao|adicionar\s+(?:uma\s+)?nota|adicionar\s+(?:uma\s+)?anotacao|guardar\s+(?:uma\s+)?(?:nota|anotacao)|salvar\s+(?:uma\s+)?nota)\b/;
const NOTE_VERB_RAW = /^(?:nova\s+nota|criar\s+(?:uma\s+)?nota|criar\s+(?:uma\s+)?anota[cç][aã]o|nova\s+anota[cç][aã]o|adicionar\s+(?:uma\s+)?nota|adicionar\s+(?:uma\s+)?anota[cç][aã]o|guardar\s+(?:uma\s+)?(?:nota|anota[cç][aã]o)|salvar\s+(?:uma\s+)?nota)\s*[:,]?\s*/i;
const ACTION_CREATE_PROJECT = /^(?:novo\s+projeto|criar\s+(?:um\s+)?projeto|adicionar\s+(?:um\s+)?projeto|iniciar\s+(?:um\s+)?projeto)\b/;
const PROJECT_VERB_RAW = /^(?:novo\s+projeto|criar\s+(?:um\s+)?projeto|adicionar\s+(?:um\s+)?projeto|iniciar\s+(?:um\s+)?projeto)\s*[:,]?\s*/i;
const ACTION_CREATE_ASSIGNMENT = /^(?:novo\s+trabalho|criar\s+(?:um\s+)?trabalho|adicionar\s+(?:um\s+)?trabalho|nova\s+entrega|marcar\s+(?:um\s+)?trabalho)\b/;
const ASSIGNMENT_VERB_RAW = /^(?:novo\s+trabalho|criar\s+(?:um\s+)?trabalho|adicionar\s+(?:um\s+)?trabalho|nova\s+entrega|marcar\s+(?:um\s+)?trabalho)\s*[:,]?\s*/i;
const ACTION_CREATE_FINANCE = /^(?:gastei|paguei|comprei|recebi|ganhei|registrar\s+(?:um\s+)?(?:gasto|despesa|receita|recebimento)|adicionar\s+(?:um\s+)?(?:gasto|despesa|receita|recebimento)|anotar\s+(?:um\s+)?gasto|novo\s+gasto|nova\s+(?:despesa|receita)|lancar\s+(?:um\s+)?(?:gasto|despesa|receita))\b/;
const ACTION_DELETE_TASK = /^(?:excluir|exclui|apagar|apaga|remover|remove|deletar|deleta)\s+(?:a\s+|o\s+|uma\s+|um\s+)?tarefa\b/;
const ACTION_DELETE_NOTE = /^(?:excluir|exclui|apagar|apaga|remover|remove|deletar|deleta)\s+(?:a\s+|o\s+|uma\s+|um\s+)?(?:anotacao|nota)\b/;
const ACTION_DELETE_EVENT = /^(?:excluir|exclui|apagar|apaga|remover|remove|cancelar|cancela|deletar|deleta)\s+(?:a\s+|o\s+|uma\s+|um\s+)?(?:evento|compromisso)\b/;
const DELETE_VERB_RAW = /^(?:excluir|exclui|apagar|apaga|remover|remove|cancelar|cancela|deletar|deleta)\s+(?:a\s+|o\s+|uma\s+|um\s+)?(?:tarefa|anota[cç][aã]o|nota|evento|compromisso)\s*[:,]?\s*/i;
const ACTION_NAVIGATE = /^(?:abrir|abre|ir\s+para|ir\s+pra|va\s+para|va\s+pra|navegar\s+para|me\s+leva\s+(?:para|pra|a)|leva\s+(?:para|pra)|acessar|acessa)\b/;
const NAV_VERB_RAW = /^(?:abrir|abre|ir\s+para|ir\s+pra|v[áa]\s+para|v[áa]\s+pra|navegar\s+para|me\s+leva\s+(?:para|pra|a)|leva\s+(?:para|pra)|acessar|acessa)\s+/i;
const ACTION_THEME = /^(?:(?:ativar|usar|mudar\s+para|colocar|trocar\s+para|por)\s+(?:o\s+)?tema\s+(?:escuro|claro|dark|light)|tema\s+(?:escuro|claro|dark|light)|modo\s+(?:escuro|claro))\b/;
const ACTION_FOCUS = /^(?:(?:ativar|entrar\s+no|sair\s+do|desligar|desativar|ligar)\s+(?:o\s+)?modo\s+foco|modo\s+foco)\b/;

export type AssistantUiAction =
  | { type: 'navigate'; to: string }
  | { type: 'theme'; theme: 'dark' | 'light' }
  | { type: 'focus'; on: boolean };

/** Opção de esclarecimento: sempre traz o texto que será reenviado ao assistente. */
export interface AssistantOption {
  id: string;
  title: string;
  hint?: string;
  followUp: string;
}

export interface AssistantEventDraft {
  title: string;
  startDate: string;
  startTime: string | null;
  type: EventItem['type'];
}

export interface AssistantNoteDraft {
  title: string;
  content: string;
  category: string;
}

export interface AssistantProjectDraft {
  name: string;
  dueDate: string | null;
}

export interface AssistantAssignmentDraft {
  title: string;
  dueDate: string | null;
  priority: Assignment['priority'];
}

export interface AssistantFinanceDraft {
  type: 'income' | 'expense';
  amount: number;
  category: string;
  categoryLabel: string;
  description: string;
  date: string;
  method: string;
}

const EVENT_TYPE_PT: Record<string, string> = {
  exam: 'prova', class: 'aula', assignment: 'entrega', appointment: 'compromisso',
  workout: 'treino', personal: 'pessoal', other: 'outro',
};

function guessEventType(title: string): EventItem['type'] {
  const n = normalize(title);
  if (/prova|avaliacao|exame|simulado/.test(n)) return 'exam';
  if (/aula|faculdade|ifba|colegio|escola/.test(n)) return 'class';
  if (/treino|academia|corrida|jogo|futebol/.test(n)) return 'workout';
  if (/entrega|trabalho/.test(n)) return 'assignment';
  if (/aniversario|festa|encontro|jantar|almoco/.test(n)) return 'personal';
  return 'appointment';
}

/** Separa título e conteúdo de “nova nota título: conteúdo”. */
export function splitNoteDraft(text: string): { title: string; content: string } {
  const clean = text.replace(/\s+/g, ' ').trim();
  const colon = clean.search(/[:–—]\s+/);
  if (colon > 0) {
    const title = clean.slice(0, colon).trim();
    const content = clean.slice(colon + 1).replace(/^\s*[-–—:]\s*/, '').trim();
    if (title) return { title: title.slice(0, 90), content };
  }
  const sentence = clean.match(/^(.{3,80}?[.!?])(?:\s+|$)/);
  if (sentence) return { title: sentence[1]!.replace(/[.!?]+$/, '').slice(0, 90), content: clean };
  if (clean.length <= 80) return { title: clean, content: '' };
  return { title: clean.slice(0, 77).trimEnd() + '…', content: clean };
}

/* ------------------------------ Resolução genérica por título ------------ */

export interface NamedResolution<T> {
  status: 'found' | 'ambiguous' | 'not_found' | 'empty_query';
  item: T | null;
  candidates: T[];
}

/** Resolve um item pelo título: exato vence; empate ou palavra repetida = ambíguo. */
export function resolveNamed<T>(items: T[], titleOf: (item: T) => string, query: string): NamedResolution<T> {
  const q = normalize(query);
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (words.length === 0) return { status: 'empty_query', item: null, candidates: [] };
  const exact = items.filter((item) => normalize(titleOf(item)) === q);
  if (exact.length === 1) return { status: 'found', item: exact[0]!, candidates: exact };
  if (exact.length > 1) return { status: 'ambiguous', item: null, candidates: exact };
  const scored = items.map((item) => {
    const hay = normalize(titleOf(item));
    const titleWords = hay.split(/[^a-z0-9]+/).filter(Boolean);
    let score = 0;
    for (const word of words) {
      if (hay.includes(word)) score += titleWords.includes(word) ? 3 : 2;
    }
    if (hay.includes(q)) score += 2;
    return { item, score };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  if (scored.length === 0) return { status: 'not_found', item: null, candidates: [] };
  const best = scored[0]!;
  const tied = scored.filter((entry) => entry.score === best.score);
  if (tied.length > 1) return { status: 'ambiguous', item: null, candidates: tied.map((entry) => entry.item) };
  return { status: 'found', item: best.item, candidates: [best.item] };
}

/* ------------------------------ Navegação por voz natural ---------------- */

const NAV_ALIASES: Array<{ alias: string; to: string }> = [
  { alias: 'inicio', to: '/' }, { alias: 'meu dia', to: '/' }, { alias: 'home', to: '/' }, { alias: 'painel', to: '/' },
  { alias: 'tarefas', to: '/tarefas' }, { alias: 'tarefa', to: '/tarefas' }, { alias: 'afazeres', to: '/tarefas' },
  { alias: 'agenda', to: '/agenda' }, { alias: 'compromissos', to: '/agenda' }, { alias: 'calendario', to: '/agenda' },
  { alias: 'anotacoes', to: '/anotacoes' }, { alias: 'anotacao', to: '/anotacoes' }, { alias: 'notas', to: '/anotacoes' }, { alias: 'segundo cerebro', to: '/anotacoes' }, { alias: 'mapa de conexoes', to: '/anotacoes' },
  { alias: 'caixa', to: '/caixa' }, { alias: 'caixa de entrada', to: '/caixa' }, { alias: 'inbox', to: '/caixa' },
  { alias: 'mapas mentais', to: '/mapas' }, { alias: 'mapa mental', to: '/mapas' }, { alias: 'mapas', to: '/mapas' }, { alias: 'meus mapas', to: '/mapas' },
  { alias: 'financas', to: '/financas' }, { alias: 'financeiro', to: '/financas' }, { alias: 'dinheiro', to: '/financas' }, { alias: 'gastos', to: '/financas' },
  { alias: 'habitos', to: '/habitos' }, { alias: 'treinos', to: '/treinos' }, { alias: 'diario', to: '/diario' },
  { alias: 'desenvolvimento', to: '/desenvolvimento' }, { alias: 'trilhas', to: '/desenvolvimento' },
  { alias: 'lazer', to: '/lazer' }, { alias: 'jogos', to: '/jogos' }, { alias: 'jogo', to: '/jogos' }, { alias: 'pausa', to: '/jogos' },
  { alias: 'musica', to: '/musica' }, { alias: 'biblioteca', to: '/biblioteca' },
  { alias: 'projetos', to: '/projetos' }, { alias: 'projeto', to: '/projetos' }, { alias: 'glowup', to: '/glowup' }, { alias: 'glow up', to: '/glowup' },
  { alias: 'estudos', to: '/estudos' }, { alias: 'disciplinas', to: '/estudos' }, { alias: 'flashcards', to: '/flashcards' },
  { alias: 'trabalhos', to: '/trabalhos' }, { alias: 'trabalho', to: '/trabalhos' }, { alias: 'revisao', to: '/revisao' },
  { alias: 'planejamento', to: '/planejamento' }, { alias: 'bloqueios', to: '/bloqueios' }, { alias: 'relatorios', to: '/relatorios' },
  { alias: 'historico', to: '/historico' }, { alias: 'alarmes', to: '/alarmes' }, { alias: 'dados', to: '/dados' }, { alias: 'backup', to: '/dados' },
  { alias: 'integracoes', to: '/integracoes' }, { alias: 'meu espaco', to: '/meu-espaco' }, { alias: 'perfil', to: '/meu-espaco' },
  { alias: 'configuracoes', to: '/configuracoes' }, { alias: 'ajuda', to: '/ajuda' }, { alias: 'temas', to: '/temas' },
  { alias: 'personalizar', to: '/personalizar' }, { alias: 'creditos', to: '/creditos' },
];

const NAV_TITLES: Record<string, string> = {
  '/': 'Meu dia', '/tarefas': 'Tarefas', '/agenda': 'Agenda', '/planejamento': 'Planejamento', '/bloqueios': 'Bloqueios fixos',
  '/habitos': 'Hábitos', '/treinos': 'Treinos', '/diario': 'Diário', '/financas': 'Finanças', '/desenvolvimento': 'Desenvolvimento',
  '/lazer': 'Lazer', '/jogos': 'Jogos', '/musica': 'Música', '/biblioteca': 'Biblioteca', '/projetos': 'Projetos', '/glowup': 'Glow Up',
  '/estudos': 'Estudos', '/flashcards': 'Flashcards', '/trabalhos': 'Trabalhos', '/caixa': 'Caixa de entrada',
  '/anotacoes': 'Anotações', '/mapas': 'Mapas mentais', '/revisao': 'Revisão', '/relatorios': 'Relatórios', '/historico': 'Histórico', '/alarmes': 'Alarmes',
  '/dados': 'Dados & IA', '/integracoes': 'Integrações', '/meu-espaco': 'Meu Espaço', '/configuracoes': 'Configurações',
  '/ajuda': 'Ajuda', '/temas': 'Temas', '/personalizar': 'Personalizar', '/creditos': 'Créditos',
};

/** Traduz “abrir minhas anotações” → rota real do app (ou null se não existir). */
export function resolveNavigation(raw: string): { to: string; title: string } | null {
  const target = normalize(raw)
    .replace(NAV_VERB_RAW, '')
    .replace(/^(?:a|o|as|os|minha|minhas|meu|meus|para|pra|no|na|em)\s+/, '')
    .replace(/[?!.]+$/, '')
    .trim();
  if (!target) return null;
  const exact = NAV_ALIASES.find((entry) => entry.alias === target);
  if (exact) return { to: exact.to, title: NAV_TITLES[exact.to] ?? exact.to };
  const titleMatch = Object.entries(NAV_TITLES).find(([, title]) => normalize(title) === target);
  if (titleMatch) return { to: titleMatch[0], title: titleMatch[1] };
  const partial = NAV_ALIASES.find((entry) => target.includes(entry.alias) && entry.alias.length >= 4);
  if (partial) return { to: partial.to, title: NAV_TITLES[partial.to] ?? partial.to };
  return null;
}

/* ------------------------------ Finanças em linguagem natural ------------ */

const FINANCE_EXPENSE_RE = /(gastei|paguei|comprei|gasto|despesa|saiu|torrei|lancar\s+(?:um\s+)?gasto)/;
const FINANCE_INCOME_RE = /(recebi|ganhei|entrou|caiu|salario|mesada|receita|recebimento)/;

const FINANCE_HINTS: Array<{ re: RegExp; category: string; label: string }> = [
  { re: /(alimenta|comida|mercado|lanche|janta|jantar|almoc|padaria|cafe|restaurante|pizza|ifood)/, category: 'alimentacao', label: 'Alimentação' },
  { re: /(onibus|uber|99|passagem|gasolina|metro|transporte|combustivel)/, category: 'transporte', label: 'Transporte' },
  { re: /(cinema|jogo|filme|show|netflix|spotify|lazer|passeio|festa)/, category: 'lazer', label: 'Lazer' },
  { re: /(livro|curso|faculdade|material escolar|apostila|caneta|caderno|xerox)/, category: 'educacao', label: 'Educação' },
  { re: /(remedio|farmacia|medico|consulta|saude|academia|dentista)/, category: 'saude', label: 'Saúde' },
  { re: /(roupa|tenis|camisa|calc|vestuario)/, category: 'vestuario', label: 'Vestuário' },
  { re: /(celular|fone|notebook|computador|tecnologia|carregador|assinatura|app)/, category: 'tecnologia', label: 'Tecnologia' },
];

const INCOME_HINTS: Array<{ re: RegExp; category: string; label: string }> = [
  { re: /mesada/, category: 'mesada', label: 'Mesada' },
  { re: /presente/, category: 'presentes', label: 'Presentes' },
  { re: /(trabalho|salario|freela|servico|bolsa|estagio)/, category: 'trabalhos', label: 'Trabalhos' },
];

/** Entende “gastei 25 reais com lanche ontem” → rascunho de lançamento financeiro. */
export function parseFinanceText(raw: string, today: string = todayISO()): AssistantFinanceDraft | null {
  const normalized = normalize(raw);
  const isExpense = FINANCE_EXPENSE_RE.test(normalized);
  const isIncome = FINANCE_INCOME_RE.test(normalized) && !isExpense;
  if (!isExpense && !isIncome) return null;
  const money = raw.match(/r\$\s*(\d+(?:[.,]\d{1,2})?)/i);
  const withCurrency = raw.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila)\b/i);
  const plain = raw.match(/(\d+(?:[.,]\d{1,2})?)/);
  const valueRaw = money?.[1] ?? withCurrency?.[1] ?? plain?.[1];
  const amount = valueRaw ? Number(valueRaw.replace(',', '.')) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const type = isIncome ? 'income' : 'expense';
  const hints = isIncome ? INCOME_HINTS : FINANCE_HINTS;
  const hint = hints.find((item) => item.re.test(normalized));
  const category = hint?.category ?? 'outros';
  const categoryLabel = hint?.label ?? 'Outros';

  const parsedWhen = parseTaskText(raw, today);
  let date = parsedWhen.dueDate ?? today;
  if (/\bontem\b/.test(normalized)) date = addDaysISO(today, -1);

  let method = 'dinheiro';
  if (/\bpix\b/.test(normalized)) method = 'pix';
  else if (/\bcredito\b|cartao\s+de\s+credito/.test(normalized)) method = 'credito';
  else if (/\bdebito\b|cartao/.test(normalized)) method = 'debito';

  let text = raw.normalize('NFC');
  const strip = [
    /\b(?:gastei|paguei|comprei|recebi|ganhei|registrar|registrei|adicionar|adicionei|anotar|anotei|lancar|lancei|novo|nova)\b/gi,
    /r\$\s*\d+(?:[.,]\d{1,2})?/gi,
    /\b\d+(?:[.,]\d{1,2})?\s*(?:reais|real|conto|pila)\b/gi,
    /\b\d+(?:[.,]\d{1,2})?\b/g,
    /\b(?:de|do|da|com|em|no|na|para|pra|num|numa|um|uma|o|a|e)\b/gi,
    /\b(?:hoje|ontem|amanha|amanhã|pix|credito|debito|cartao)\b/gi,
  ];
  for (let pass = 0; pass < 2; pass += 1) for (const pattern of strip) text = text.replace(pattern, ' ');
  text = text.replace(/\s+/g, ' ').replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, '').trim();
  // "gastei 20 no lanche" → sobra "lanche". Se o texto removido deixou espaços, tenta de novo sem o "no".
  const description = (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 120) || (isIncome ? 'Recebimento' : 'Gasto');

  return { type, amount: Math.round(amount * 100) / 100, category, categoryLabel, description, date, method };
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function detectIntent(raw: string): AssistantIntent {
  const q = stripSoftening(normalize(raw));
  if (!q) return 'unknown';
  if (ACTION_NOTE_TO_TASK.test(q)) return 'note_to_task';
  if (ACTION_HABIT.test(q)) return 'toggle_habit';
  if (ACTION_DELETE_TASK.test(q)) return 'delete_task';
  if (ACTION_DELETE_NOTE.test(q)) return 'delete_note';
  if (ACTION_DELETE_EVENT.test(q)) return 'delete_event';
  if (ACTION_COMPLETE.test(q)) return 'complete_task';
  if (ACTION_POSTPONE.test(q)) return 'postpone_task';
  if (ACTION_CREATE_EVENT.test(q)) return 'create_event';
  if (ACTION_CREATE_NOTE.test(q)) return 'create_note';
  if (ACTION_CREATE_PROJECT.test(q)) return 'create_project';
  if (ACTION_CREATE_ASSIGNMENT.test(q)) return 'create_assignment';
  if (ACTION_CREATE_FINANCE.test(q)) return 'create_finance';
  if (ACTION_CREATE.test(q)) return 'create_task';
  if (ACTION_THEME.test(q)) return 'theme';
  if (ACTION_FOCUS.test(q)) return 'focus';
  if (ACTION_NAVIGATE.test(q)) return 'navigate';
  // Antes de qualquer palavra fraca ("dia", "aula"): a frase inteira é conversa?
  const talk = detectTalk(q);
  if (talk) return talkIntent(talk);
  if (/\b(?:organizar|organiza|arrumar|arruma|triagem|montar\s+o\s+dia|planejar)\b/.test(q)) return 'organize';
  if (/\b(?:como\s+(?:faco|usar|funciona)|o\s+que\s+voce\s+(?:faz|sabe)|ajuda|help|comandos)\b/.test(q)) return 'help';
  if (/\b(?:resumo\s+(?:do\s+dia|geral)|visao\s+geral|panorama|briefing|como\s+estou\s+indo)\b/.test(q)) return 'overview';
  if (/\b(?:atrasad|vencid|esquec)/.test(q)) return 'overdue';
  if (/\bnotas?\b.*\b(?:relacion|conex|parecid|link)/.test(q)) return 'notes';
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

export type AssistantActionIntent =
  | 'create_task' | 'complete_task' | 'postpone_task' | 'note_to_task'
  | 'create_event' | 'create_note' | 'create_project' | 'create_assignment' | 'create_finance'
  | 'delete_task' | 'delete_note' | 'delete_event' | 'toggle_habit';

export interface AssistantConfirmPlan {
  kind: 'confirm';
  intent: AssistantActionIntent;
  /** Texto claro do que vai acontecer, mostrado antes de executar. */
  preview: string;
  detail?: string;
  parsed?: ParsedTask;
  task?: TaskWithSubtasks;
  /** Anotação de origem (transformar em tarefa) ou alvo de exclusão. */
  note?: Note;
  event?: EventItem;
  habit?: HabitWithLogs;
  eventDraft?: AssistantEventDraft;
  noteDraft?: AssistantNoteDraft;
  projectDraft?: AssistantProjectDraft;
  assignmentDraft?: AssistantAssignmentDraft;
  financeDraft?: AssistantFinanceDraft;
  /** Dias a adiar (sempre ≥ 1). */
  days?: number;
  /** Compromissos já marcados que se sobrepõem ao horário proposto. */
  conflicts?: AssistantEventConflict[];
}

export interface AssistantClarifyPlan {
  kind: 'clarify';
  intent: AssistantIntent;
  message: string;
  /** Opções para o usuário escolher quando há mais de uma possibilidade. */
  options: AssistantOption[];
}

export interface AssistantAnswerPlan {
  kind: 'answer';
  reply: AssistantReply;
  /** Efeito no app depois de responder (navegar, tema, modo foco). */
  ui?: AssistantUiAction;
}

export type AssistantTurnPlan = AssistantConfirmPlan | AssistantClarifyPlan | AssistantAnswerPlan;

function taskOptions(tasks: TaskWithSubtasks[], verb: 'concluir' | 'adiar' | 'excluir tarefa'): AssistantOption[] {
  return tasks.slice(0, 6).map((task) => ({
    id: task.id,
    title: task.title,
    hint: task.dueDate ? formatDateBR(task.dueDate) : undefined,
    followUp: `${verb} ${task.title}`,
  }));
}

function daysBetween(from: string, to: string): number {
  const [ay, am, ad] = from.split('-').map(Number);
  const [by, bm, bd] = to.split('-').map(Number);
  const a = Date.UTC(ay ?? 1970, (am ?? 1) - 1, ad ?? 1);
  const b = Date.UTC(by ?? 1970, (bm ?? 1) - 1, bd ?? 1);
  return Math.round((b - a) / 86400000);
}

/** “resumo de biologia para sexta” → { query: 'resumo de biologia', date: '...' }. */
export function splitPostponeDate(target: string, today: string): { query: string; date: string } | null {
  const match = target.match(/^(.*\S)\s+(?:para|pra)\s+(\S.*)$/i);
  if (!match) return null;
  const parsed = parseTaskText(match[2]!, today);
  if (!parsed.dueDate) return null;
  const query = match[1]!.replace(/\s+(?:para|pra)$/i, '').trim();
  if (!query) return null;
  return { query, date: parsed.dueDate };
}

/* ==================== Conflitos de horário e horário livre ================ */

export interface AssistantEventConflict {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
}

const minutesOf = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

const hhmm = (mins: number): string => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** Faixa de minutos ocupada por um compromisso com horário; sem horário, não ocupa faixa. */
function eventRange(event: Pick<EventItem, 'startDate' | 'startTime' | 'endDate' | 'endTime'>): { start: number; end: number } | null {
  if (!event.startTime || !/^\d{2}:\d{2}$/.test(event.startTime)) return null;
  const start = minutesOf(event.startTime);
  if (event.endDate && event.endDate !== event.startDate) return { start, end: 24 * 60 };
  let end = event.endTime && /^\d{2}:\d{2}$/.test(event.endTime) ? minutesOf(event.endTime) : start + 60;
  if (end <= start) end = start + 60;
  return { start, end };
}

/**
 * Compromissos do mesmo dia cujo horário se sobrepõe ao proposto.
 * Sem horário no rascunho não há conflito de faixa (um evento de dia inteiro não bloqueia horários).
 * A duração presumida de um compromisso sem término é de 60 minutos.
 */
export function findEventConflicts(
  events: EventItem[],
  draft: { startDate: string; startTime: string | null; endTime?: string | null },
): AssistantEventConflict[] {
  if (!draft.startTime || !/^\d{2}:\d{2}$/.test(draft.startTime)) return [];
  const start = minutesOf(draft.startTime);
  const end = draft.endTime && /^\d{2}:\d{2}$/.test(draft.endTime) ? Math.max(minutesOf(draft.endTime), start + 1) : start + 60;
  const out: AssistantEventConflict[] = [];
  for (const event of events) {
    if (event.startDate !== draft.startDate) continue;
    const range = eventRange(event);
    if (!range) continue;
    if (range.start < end && start < range.end) {
      out.push({ id: event.id, title: event.title, startTime: hhmm(range.start), endTime: hhmm(Math.min(range.end, 24 * 60 - 1)) });
    }
  }
  return out.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Primeiro intervalo livre do dia (entre 08:00 e 22:00) com a duração pedida. */
export function suggestFreeSlot(
  events: EventItem[],
  date: string,
  durationMin = 60,
  dayStart = 8 * 60,
  dayEnd = 22 * 60,
): { startTime: string; endTime: string } | null {
  const busy = events
    .filter((event) => event.startDate === date)
    .map((event) => eventRange(event))
    .filter((range): range is { start: number; end: number } => range !== null)
    .sort((a, b) => a.start - b.start);
  let cursor = dayStart;
  for (const range of busy) {
    if (range.end <= cursor) continue;
    if (range.start - cursor >= durationMin) break;
    cursor = Math.max(cursor, range.end);
  }
  if (cursor + durationMin > dayEnd) return null;
  return { startTime: hhmm(cursor), endTime: hhmm(cursor + durationMin) };
}

const EMPTY_CLARIFY = (intent: AssistantIntent, message: string): AssistantClarifyPlan =>
  ({ kind: 'clarify', intent, options: [], message });

/** Remove conectivos de data que sobram no fim do título (“app de receitas até”). */
function tidyParsedTitle(title: string): string {
  let out = title.trim();
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(/\s+(?:at[eé]|para|pra|no|na|em|dia|de)\s*$/i, '').trim();
    if (next === out) break;
    out = next;
  }
  return out || title.trim();
}

/**
 * Planeja a resposta a uma frase: para ações, devolve uma prévia que precisa
 * de confirmação; em ambiguidade, pede esclarecimento em vez de adivinhar.
 * Não altera nenhum dado.
 */
export function planAssistantTurn(raw: string, snapshot: AssistantSnapshot): AssistantTurnPlan {
  const clean = raw.trim();
  const today = snapshot.today ?? todayISO();
  const q = normalize(clean);
  const intent = detectIntent(clean);
  const pending = snapshot.tasks.filter(isTaskPending);

  if (intent === 'note_to_task') {
    const query = noteTarget(clean);
    const resolution = resolveNoteTarget(snapshot.notes, query);
    if (resolution.status === 'found' && resolution.note) {
      const note = resolution.note;
      return {
        kind: 'confirm', intent, note,
        preview: `Criar a tarefa “${note.title}” a partir da anotação`,
        detail: 'A tarefa nasce com o título da anotação e vence hoje. A anotação continua intacta; você pode desfazer depois.',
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

  /* ---------------------------- Interface (sem alterar dados) ------------- */
  if (intent === 'theme') {
    const theme = /(?:claro|light)/.test(q) ? 'light' : 'dark';
    return {
      kind: 'answer',
      reply: { intent, text: theme === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.' },
      ui: { type: 'theme', theme },
    };
  }
  if (intent === 'focus') {
    const off = /\b(?:sair|desligar|desativar|desliga|desativa)\b/.test(q);
    return {
      kind: 'answer',
      reply: { intent, text: off ? 'Modo foco desligado: a barra lateral voltou.' : 'Modo foco ativado: a barra lateral fica escondida até você desligar.' },
      ui: { type: 'focus', on: !off },
    };
  }
  if (intent === 'navigate') {
    const nav = resolveNavigation(clean);
    if (!nav) {
      return {
        kind: 'answer',
        reply: { intent, text: 'Não achei essa área. Tente “abrir tarefas”, “abrir anotações”, “abrir agenda”, “abrir finanças”, “abrir ajuda” ou “abrir meu espaço”.' },
      };
    }
    return { kind: 'answer', reply: { intent, text: `Abrindo ${nav.title}…` }, ui: { type: 'navigate', to: nav.to } };
  }

  /* ---------------------------- Novos compromissos ------------------------ */
  if (intent === 'create_event') {
    const rest = clean.replace(EVENT_VERB_RAW, '').trim();
    if (!rest) return EMPTY_CLARIFY(intent, 'O que você quer agendar? Exemplo: “agendar dentista amanhã às 10h”.');
    const parsed = parseTaskText(rest, today);
    const eventTitle = tidyParsedTitle(parsed.title);
    if (!eventTitle || eventTitle === 'Nova tarefa') return EMPTY_CLARIFY(intent, 'Escreva o nome do compromisso. Exemplo: “agendar dentista sexta às 10h”.');
    if (!parsed.dueDate) return EMPTY_CLARIFY(intent, `Para qual dia é “${eventTitle}”? Diga, por exemplo, “agendar ${eventTitle} amanhã${parsed.dueTime ? ` às ${parsed.dueTime}` : ' às 10h'}”.`);
    const type = guessEventType(eventTitle);
    const when = `${humanDate(parsed.dueDate, today)} (${formatDateBR(parsed.dueDate)})${parsed.dueTime ? ` às ${parsed.dueTime}` : ' · sem horário definido'}`;
    const conflicts = findEventConflicts(snapshot.events, { startDate: parsed.dueDate, startTime: parsed.dueTime });
    const freeSlot = parsed.dueTime ? suggestFreeSlot(snapshot.events, parsed.dueDate) : null;
    const conflictText = conflicts.length > 0
      ? ` Atenção: sobrepõe ${conflicts.slice(0, 3).map((item) => `“${item.title}” (${item.startTime}–${item.endTime})`).join(', ')}${conflicts.length > 3 ? ` e mais ${conflicts.length - 3}` : ''}.${freeSlot ? ` Horário livre no dia: ${freeSlot.startTime}–${freeSlot.endTime}.` : ''} Se quiser outro horário, cancele e diga o novo horário.`
      : '';
    return {
      kind: 'confirm', intent,
      eventDraft: { title: eventTitle, startDate: parsed.dueDate, startTime: parsed.dueTime, type },
      conflicts,
      preview: `Agendar “${eventTitle}”`,
      detail: `${when} · tipo ${EVENT_TYPE_PT[type] ?? type}. Entra na Agenda; você pode desfazer depois.${conflictText}`,
    };
  }

  /* ---------------------------- Novas anotações --------------------------- */
  if (intent === 'create_note') {
    const rest = clean.replace(NOTE_VERB_RAW, '').trim();
    if (!rest) return EMPTY_CLARIFY(intent, 'O que a anotação deve guardar? Exemplo: “criar nota ideias de presente: caneca, livro, fone”.');
    const draft = splitNoteDraft(rest);
    if (!draft.title) return EMPTY_CLARIFY(intent, 'Escreva um título para a anotação. Exemplo: “criar nota receitas: bolo de cenoura”.');
    return {
      kind: 'confirm', intent,
      noteDraft: { title: draft.title, content: draft.content, category: 'personal' },
      preview: `Criar a anotação “${draft.title}”`,
      detail: draft.content ? `Conteúdo: ${draft.content.slice(0, 140)}${draft.content.length > 140 ? '…' : ''}` : 'Só o título; você pode completar depois em Anotações.',
    };
  }

  /* ---------------------------- Novos projetos / trabalhos ---------------- */
  if (intent === 'create_project') {
    const rest = clean.replace(PROJECT_VERB_RAW, '').trim();
    if (!rest) return EMPTY_CLARIFY(intent, 'Qual é o projeto? Exemplo: “novo projeto app de receitas até sexta”.');
    const parsed = parseTaskText(rest, today);
    const rawName = tidyParsedTitle(parsed.title);
    const name = rawName && rawName !== 'Nova tarefa' ? rawName : '';
    if (!name) return EMPTY_CLARIFY(intent, 'Qual é o nome do projeto? Exemplo: “novo projeto horta em casa”.');
    return {
      kind: 'confirm', intent,
      projectDraft: { name, dueDate: parsed.dueDate },
      preview: `Criar o projeto “${name}”`,
      detail: parsed.dueDate ? `Prazo ${humanDate(parsed.dueDate, today)} (${formatDateBR(parsed.dueDate)}) · começa como ativo em Projetos.` : 'Sem prazo; começa como ativo em Projetos, onde você adiciona etapas.',
    };
  }
  if (intent === 'create_assignment') {
    const rest = clean.replace(ASSIGNMENT_VERB_RAW, '').trim();
    if (!rest) return EMPTY_CLARIFY(intent, 'Qual é o trabalho? Exemplo: “novo trabalho resumo de história para sexta”.');
    const parsed = parseTaskText(rest, today);
    const workTitle = tidyParsedTitle(parsed.title);
    if (!workTitle || workTitle === 'Nova tarefa') return EMPTY_CLARIFY(intent, 'Escreva o nome do trabalho. Exemplo: “criar trabalho maquete de geografia para dia 24”.');
    const priority = parsed.priority;
    return {
      kind: 'confirm', intent,
      assignmentDraft: { title: workTitle, dueDate: parsed.dueDate, priority },
      preview: `Criar o trabalho “${workTitle}”`,
      detail: [
        parsed.dueDate ? `Entrega ${humanDate(parsed.dueDate, today)} (${formatDateBR(parsed.dueDate)})` : 'Sem prazo de entrega',
        priority !== 'medium' ? `prioridade ${priority === 'urgent' ? 'urgente' : priority === 'high' ? 'alta' : 'baixa'}` : '',
      ].filter(Boolean).join(' · '),
    };
  }

  /* ---------------------------- Finanças ----------------------------------- */
  if (intent === 'create_finance') {
    const draft = parseFinanceText(clean, today);
    if (!draft) {
      return EMPTY_CLARIFY(intent, 'Qual foi o valor? Sem ele não dá para lançar em Finanças. Exemplo: “gastei 25 reais com lanche”.');
    }
    const what = draft.type === 'income' ? 'recebimento' : 'gasto';
    return {
      kind: 'confirm', intent, financeDraft: draft,
      preview: `Registrar ${what} de ${formatBRL(draft.amount)} — “${draft.description}”`,
      detail: `Categoria ${draft.categoryLabel} · ${humanDate(draft.date, today)} (${formatDateBR(draft.date)}) · ${draft.method}. Entra em Finanças; você pode desfazer depois.`,
    };
  }

  /* ---------------------------- Hábitos ------------------------------------ */
  if (intent === 'toggle_habit') {
    const target = clean.replace(HABIT_VERB_RAW, '').trim();
    const activeHabits = snapshot.habits.filter((h) => h.active);
    if (activeHabits.length === 0) return EMPTY_CLARIFY(intent, 'Você ainda não tem hábitos ativos. Crie um em Hábitos e depois diga “marquei [hábito]”.');
    const doneToday = (h: HabitWithLogs) => h.logs.some((l) => l.completed && l.date === today);
    const res = resolveNamed(activeHabits, (h) => h.name, target);
    const asOptions = (list: HabitWithLogs[]): AssistantOption[] => list.slice(0, 6).map((h) => ({
      id: h.id, title: h.name, hint: doneToday(h) ? 'feito hoje' : undefined, followUp: `marquei ${h.name}`,
    }));
    if (res.status === 'found' && res.item) {
      if (doneToday(res.item)) {
        return { kind: 'answer', reply: { intent, text: `“${res.item.name}” já está marcado como feito hoje. Nada foi alterado.` } };
      }
      return {
        kind: 'confirm', intent, habit: res.item,
        preview: `Marcar o hábito “${res.item.name}” como feito hoje`,
        detail: `${humanDate(today, today)} (${formatDateBR(today)}) · você pode desfazer depois.`,
      };
    }
    if (res.status === 'ambiguous') {
      return { kind: 'clarify', intent, options: asOptions(res.candidates), message: `Mais de um hábito combina com “${target || 'isso'}”. Qual deles você fez?` };
    }
    return {
      kind: 'clarify', intent, options: asOptions(activeHabits),
      message: target
        ? `Não achei o hábito “${target}”. Seus hábitos ativos: ${activeHabits.slice(0, 5).map((h) => h.name).join(' • ')}.`
        : 'Qual hábito você quer marcar como feito hoje?',
    };
  }

  /* ---------------------------- Exclusões (sempre com confirmação) --------- */
  if (intent === 'delete_task') {
    const target = clean.replace(DELETE_VERB_RAW, '').trim();
    if (!target) return { kind: 'clarify', intent, options: taskOptions(pending, 'excluir tarefa'), message: 'Qual tarefa você quer excluir? Ela vai para a Lixeira e pode ser restaurada.' };
    const res = resolveTaskTarget(snapshot.tasks, target);
    if (res.status === 'found' && res.task) {
      return {
        kind: 'confirm', intent, task: res.task,
        preview: `Excluir a tarefa “${res.task.title}”`,
        detail: 'Ela vai para Dados & IA → Lixeira e pode ser restaurada; você também pode desfazer logo abaixo.',
      };
    }
    if (res.status === 'ambiguous') {
      return { kind: 'clarify', intent, options: taskOptions(res.candidates, 'excluir tarefa'), message: `Mais de uma tarefa combina com “${target}”. Qual delas excluir?` };
    }
    return {
      kind: 'clarify', intent, options: taskOptions(pending, 'excluir tarefa'),
      message: pending.length ? `Não achei “${target}” nas tarefas pendentes. Você tem: ${pending.slice(0, 5).map((t) => t.title).join(' • ')}.` : `Não achei “${target}” e não há tarefas pendentes agora.`,
    };
  }
  if (intent === 'delete_note') {
    const target = clean.replace(DELETE_VERB_RAW, '').trim();
    if (!target) return EMPTY_CLARIFY(intent, 'Qual anotação você quer excluir? Exemplo: “excluir a anotação viagem”.');
    const res = resolveNoteTarget(snapshot.notes, target);
    if (res.status === 'found' && res.note) {
      return {
        kind: 'confirm', intent, note: res.note,
        preview: `Excluir a anotação “${res.note.title}”`,
        detail: 'Ela vai para Dados & IA → Lixeira (os vínculos [[wikilinks]] não voltam ao restaurar); você também pode desfazer logo abaixo.',
      };
    }
    const noteOptions = (list: Note[]): AssistantOption[] => list.slice(0, 6).map((n) => ({ id: n.id, title: n.title, followUp: `excluir a anotação ${n.title}` }));
    if (res.status === 'ambiguous') {
      return { kind: 'clarify', intent, options: noteOptions(res.candidates), message: `Mais de uma anotação combina com “${target}”. Qual delas excluir?` };
    }
    if (snapshot.notes.length === 0) return EMPTY_CLARIFY(intent, 'Você não tem anotações para excluir.');
    return { kind: 'clarify', intent, options: noteOptions(snapshot.notes), message: `Não achei a anotação “${target}”. Suas anotações: ${snapshot.notes.slice(0, 5).map((n) => n.title).join(' • ')}.` };
  }
  if (intent === 'delete_event') {
    const target = clean.replace(DELETE_VERB_RAW, '').trim();
    if (!target) return EMPTY_CLARIFY(intent, 'Qual compromisso você quer cancelar? Exemplo: “cancelar evento dentista”.');
    const res = resolveNamed(snapshot.events, (e) => e.title, target);
    const eventOptions = (list: EventItem[]): AssistantOption[] => list.slice(0, 6).map((e) => ({
      id: e.id, title: e.title, hint: formatDateBR(e.startDate), followUp: `cancelar evento ${e.title}`,
    }));
    if (res.status === 'found' && res.item) {
      const event = res.item;
      return {
        kind: 'confirm', intent, event,
        preview: `Excluir o compromisso “${event.title}”`,
        detail: `${humanDate(event.startDate, today)} (${formatDateBR(event.startDate)})${event.startTime ? ` às ${event.startTime.slice(0, 5)}` : ''} · vai para Dados & IA → Lixeira; você também pode desfazer logo abaixo.`,
      };
    }
    if (res.status === 'ambiguous') return { kind: 'clarify', intent, options: eventOptions(res.candidates), message: `Mais de um compromisso combina com “${target}”. Qual deles excluir?` };
    if (snapshot.events.length === 0) return EMPTY_CLARIFY(intent, 'Não há compromissos registrados para excluir.');
    return {
      kind: 'clarify', intent, options: eventOptions(snapshot.events),
      message: `Não achei o compromisso “${target}”. Compromissos registrados: ${snapshot.events.slice(0, 5).map((e) => e.title).join(' • ')}.`,
    };
  }

  /* ---------------------------- Perguntas ---------------------------------- */
  if (intent !== 'create_task' && intent !== 'complete_task' && intent !== 'postpone_task') {
    return { kind: 'answer', reply: answerQuestion(clean, snapshot) };
  }

  /* ---------------------------- Tarefas: criar, concluir, adiar ------------ */
  const target = actionTarget(clean);
  if (!target) {
    if (intent === 'create_task') {
      return EMPTY_CLARIFY(intent, 'O que você quer adicionar? Exemplo: “adicionar pagar boleto amanhã às 9h”.');
    }
    const verb = intent === 'complete_task' ? 'concluir' : 'adiar';
    return {
      kind: 'clarify', intent,
      message: intent === 'complete_task'
        ? 'Qual tarefa você quer concluir? Diga o nome dela. Exemplo: “concluir lavar louça”.'
        : 'Qual tarefa você quer adiar? Diga o nome dela. Exemplo: “adiar resumo de biologia para sexta”.',
      options: taskOptions(pending, verb),
    };
  }

  if (intent === 'create_task') {
    const parsed = parseTaskText(target, today);
    if (parsed.title === 'Nova tarefa' && !parsed.dueDate && !parsed.dueTime) {
      return EMPTY_CLARIFY(intent, 'Escreva o que precisa ser feito. Exemplo: “adicionar estudar matemática amanhã às 15h”.');
    }
    const when = describeParsed(parsed, today);
    return {
      kind: 'confirm', intent, parsed,
      preview: `Criar a tarefa “${parsed.title}”`,
      detail: [when, parsed.category ? `categoria ${categoryLabel(parsed.category)}` : ''].filter(Boolean).join(' · ')
        || 'Sem prazo definido, entra em Tarefas para hoje.',
    };
  }

  const dateSplit = intent === 'postpone_task' ? splitPostponeDate(target, today) : null;
  const query = dateSplit?.query ?? target;
  const res = resolveTaskTarget(snapshot.tasks, query);
  const verb = intent === 'complete_task' ? 'concluir' : 'adiar';
  if (res.status === 'empty_query') {
    return {
      kind: 'clarify', intent, options: taskOptions(pending, verb),
      message: `Diga o nome da tarefa que você quer ${verb}.`,
    };
  }
  if (res.status === 'not_found') {
    return {
      kind: 'clarify', intent, options: taskOptions(pending, verb),
      message: pending.length
        ? `Não achei “${query}” nas tarefas pendentes. Você tem: ${pending.slice(0, 5).map((t) => t.title).join(' • ')}.`
        : `Não achei “${query}” e não há tarefas pendentes agora.`,
    };
  }
  if (res.status === 'ambiguous') {
    return {
      kind: 'clarify', intent, options: taskOptions(res.candidates, verb),
      message: `Mais de uma tarefa combina com “${query}”. Qual delas?`,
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

  const currentDetail = [
    task.dueDate ? `Prazo atual ${formatDateBR(task.dueDate)}` : 'Sem prazo atual',
    task.priority === 'urgent' || task.priority === 'high' ? `prioridade ${task.priority === 'urgent' ? 'urgente' : 'alta'}` : '',
  ].filter(Boolean).join(' · ');

  if (dateSplit) {
    const base = task.dueDate && task.dueDate > today ? task.dueDate : today;
    if (dateSplit.date <= base) {
      return {
        kind: 'clarify', intent, options: [],
        message: `“${task.title}” tem prazo ${formatDateBR(base)}. Escolha uma data depois dessa para adiar, por exemplo “adiar ${task.title} para semana que vem”.`,
      };
    }
    return {
      kind: 'confirm', intent, task, days: daysBetween(base, dateSplit.date),
      preview: `Adiar a tarefa “${task.title}” para ${humanDate(dateSplit.date, today)} (${formatDateBR(dateSplit.date)})`,
      detail: currentDetail,
    };
  }

  const nextDate = addDaysISO(today, 1);
  return {
    kind: 'confirm', intent, task, days: 1,
    preview: `Adiar a tarefa “${task.title}” para amanhã (${formatDateBR(nextDate)})`,
    detail: currentDetail,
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

  const talk = detectTalk(stripSoftening(q));
  if (talk) {
    const todayHabits = habits.filter((h) => h.active && isScheduledOn(h, today));
    const doneHabits = todayHabits.filter((h) => h.logs.some((l) => l.completed && l.date === today));
    const context: TalkContext = {
      name: snapshot.userName,
      hour: new Date().getHours(),
      pending: pending.length,
      todayTasks: todayTasks.length,
      overdue: overdue.length,
      events: todayEvents.length,
      habitsDone: doneHabits.length,
      habitsTotal: todayHabits.length,
      nextTask: [...todayTasks].sort((a, b) => (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'))[0]?.title
        ?? [...overdue].sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))[0]?.title
        ?? null,
    };
    return reply(talkReply(talk, context), talkIntent(talk));
  }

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

    case 'overview': {
      const dueHabits = habits.filter((h) => h.active && isScheduledOn(h, today));
      const doneHabits = dueHabits.filter((h) => h.logs.some((l) => l.completed && l.date === today));
      const income = finance.filter((f) => f.type === 'income').reduce((s, f) => s + f.amount, 0);
      const expense = finance.filter((f) => f.type === 'expense').reduce((s, f) => s + f.amount, 0);
      const parts: string[] = [`Resumo de ${formatDateBR(today)}:`];
      parts.push(`${pending.length} tarefa(s) pendente(s), ${todayTasks.length} para hoje${overdue.length ? ` e ${overdue.length} atrasada(s)` : ''}.`);
      parts.push(todayEvents.length
        ? `Compromissos hoje: ${todayEvents.map((e) => `${e.title}${e.startTime ? ` às ${e.startTime.slice(0, 5)}` : ''}`).join(' • ')}.`
        : 'Sem compromissos hoje.');
      if (dueHabits.length) parts.push(`Hábitos: ${doneHabits.length}/${dueHabits.length} feitos.`);
      if (openAssignments.length) parts.push(`Trabalhos em aberto: ${openAssignments.length}${dueSoon.length ? ` (${dueSoon.length} nos próximos 7 dias)` : ''}.`);
      if (notes.length) parts.push(`${notes.length} anotação(ões) guardada(s).`);
      if (finance.length) parts.push(`Saldo ${brl(income - expense)}.`);
      const next = [...todayTasks].sort((a, b) => (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'))[0] ?? overdue[0];
      if (next) parts.push(`Próximo passo sugerido: “${next.title}”.`);
      parts.push('Posso agir por você: “agendar dentista amanhã às 10h”, “criar nota ideias: …”, “gastei 20 reais com lanche”, “marcar hábito academia” — sempre com prévia.');
      return reply(parts.join(' '));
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
      if (/\b(?:relacion|conex|parecid|link)/.test(q)) {
        const seed = notes[0]!;
        const suggestions = suggestNoteLinks(seed, notes);
        if (suggestions.length === 0) return reply(`Não encontrei relações fortes para “${seed.title}” com base em tags e palavras do título. Nada foi alterado.`);
        return reply(`Relações sugeridas para “${seed.title}” (não gravei nada): ${listOf(suggestions.map((s) => `“${s.title}” — ${s.reason}`), 4)} Para conectar, escreva [[${suggestions[0]!.title}]] no texto da nota.`);
      }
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
      return reply('Pergunte do seu jeito, eu leio só os dados deste aparelho. Perguntas: “o que tenho hoje?”, “e amanhã?”, “resumo do dia”, “organizar meu dia”, “tarefas atrasadas”, “como estão minhas notas?”, “quanto gastei este mês?”. Ações (sempre com prévia, confirmação e desfazer): “adicionar estudar matemática amanhã às 15h”, “concluir lavar louça”, “adiar resumo de biologia para sexta”, “excluir tarefa X”, “agendar dentista sexta às 10h”, “criar nota ideias: …”, “excluir a anotação X”, “novo projeto horta em casa”, “novo trabalho resumo de história para dia 24”, “gastei 25 reais com lanche”, “recebi 100 reais de mesada”, “marcar hábito academia”, “transformar a anotação [título] em tarefa”. Também abro áreas (“abrir finanças”, “abrir anotações”), troco o tema (“tema escuro”) e ligo o modo foco (“ativar modo foco”). Nada é alterado sem a sua confirmação.');

    default: {
      // Sem intenção clara: tenta achar uma tarefa parecida e depois procura no resto do acervo local.
      const guess = findTask(tasks, raw);
      if (guess) {
        return reply(`Não entendi se é pergunta ou ação. Se for sobre “${guess.title}” (${guess.dueDate ? formatDateBR(guess.dueDate) : 'sem prazo'}), posso concluir, adiar ou excluir. Se for uma tarefa nova, diga “adicionar ${raw.trim()}”.`, 'unknown');
      }
      const found = searchEverything(raw, snapshot);
      if (found.length > 0) {
        return reply(`Achei relacionado a isso: ${listOf(found, 5)} Para agir, diga “adicionar …”, “concluir …”, “abrir …” ou “organizar meu dia”.`, 'unknown');
      }
      return reply('Ainda não peguei essa. Tente “resumo do dia”, “o que tenho hoje?”, “organizar meu dia”, “agendar dentista amanhã às 10h”, “criar nota ideias: …”, “gastei 20 reais com lanche”, “abrir anotações” ou diga “ajuda” para ver tudo o que sei fazer.', 'unknown');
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
export interface NoteLinkSuggestion {
  noteId: string;
  title: string;
  reason: string;
  score: number;
}

/**
 * Sugere notas relacionadas com base em tags em comum e palavras do título
 * (≥ 4 letras, ignorando palavras vazias). É só uma sugestão: nada é gravado.
 */
export function suggestNoteLinks(seed: Pick<Note, 'id' | 'title' | 'tags'>, notes: Note[], limit = 4): NoteLinkSuggestion[] {
  const stop = new Set(['para', 'como', 'com', 'sem', 'dos', 'das', 'uma', 'sobre', 'pelo', 'pela', 'mais', 'esse', 'essa', 'isso', 'que', 'por']);
  const tokens = (text: string) => new Set(normalize(text).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !stop.has(w)));
  const seedTags = new Set(seed.tags.map((t) => t.toLowerCase()));
  const seedWords = tokens(seed.title);
  const out: NoteLinkSuggestion[] = [];
  for (const note of notes) {
    if (note.id === seed.id) continue;
    const sharedTags = note.tags.filter((t) => seedTags.has(t.toLowerCase()));
    const sharedWords = [...tokens(note.title)].filter((w) => seedWords.has(w));
    const score = sharedTags.length * 2 + sharedWords.length;
    if (score <= 0) continue;
    const reason = sharedTags.length
      ? `tag${sharedTags.length > 1 ? 's' : ''} em comum: ${sharedTags.map((t) => `#${t}`).join(', ')}`
      : `palavra${sharedWords.length > 1 ? 's' : ''} em comum no título: ${sharedWords.join(', ')}`;
    out.push({ noteId: note.id, title: note.title, reason, score });
  }
  return out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'pt-BR')).slice(0, limit);
}

export function suggestionsFor(snapshot: AssistantSnapshot): string[] {
  const today = snapshot.today ?? todayISO();
  const pending = snapshot.tasks.filter(isTaskPending);
  const overdue = pending.filter((t) => isTaskOverdue(t, today));
  const brief = buildOrganizerBrief(snapshot);
  const base = ['O que tenho hoje?', 'Resumo do dia', 'Como estão minhas notas?'];
  if (overdue.length > 0) base.unshift('Tarefas atrasadas');
  if (brief.suggestions.length > 0) base.unshift('Organizar meu dia');
  if (pending.length > 0) base.push('O que priorizar agora?');
  if (snapshot.notes.length > 0) base.push('Abrir anotações');
  if (pending.length === 0) base.push('Como está meu saldo?');
  base.push('O que você sabe fazer?');
  return [...new Set(base)].slice(0, 5);
}
