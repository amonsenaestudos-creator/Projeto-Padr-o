import type { EventItem, Task, TaskCategory } from '@/types';
import type { LeisureKind } from './life';
import { normalize, parseTaskText } from './assistant';
import { todayISO } from '@/utils/date';

/**
 * Captura universal: uma frase entra, o app sugere o módulo certo.
 *
 * Regras de honestidade:
 * - nada de "adivinhar" valor, data ou tipo acadêmico: quando falta um dado
 *   obrigatório, a prévia mostra a pergunta em vez de salvar;
 * - o usuário confirma o destino sempre que o tipo não for óbvio;
 * - a classificação é local (regex + o parser que já existe), sem IA externa.
 */

export type CaptureKind = 'task' | 'event' | 'note' | 'finance' | 'leisure' | 'habit' | 'inbox';

export const CAPTURE_KIND_LABEL: Record<CaptureKind, string> = {
  task: 'Tarefa',
  event: 'Compromisso',
  note: 'Anotação',
  finance: 'Finanças',
  leisure: 'Lazer',
  habit: 'Hábito',
  inbox: 'Caixa de entrada',
};

export interface CaptureDraft {
  kind: CaptureKind;
  raw: string;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Task['priority'];
  category: TaskCategory;
  estimatedMinutes: number | null;
  eventType: EventItem['type'] | null;
  finance: { type: 'income' | 'expense'; amount: number | null; category: string; description: string } | null;
  leisureKind: LeisureKind | null;
  habit: { frequency: 'daily' | 'weekly'; targetPerWeek: number } | null;
  recognized: string[];
  missing: string[];
  question: string | null;
  confidence: 'alta' | 'média' | 'baixa';
}

const NUMBER_WORDS: Record<string, number> = {
  uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
};

const EXPENSE_WORDS = /(gastei|paguei|comprei|gasto|despesa|saiu|torrei)/;
const INCOME_WORDS = /(recebi|ganhei|entrou|caiu|salario|mesada)/;

const FINANCE_CATEGORY_HINTS: Array<{ re: RegExp; category: string; label: string }> = [
  { re: /(alimenta|comida|mercado|lanche|janta|jantar|almoc|padaria|cafe|restaurante)/, category: 'alimentacao', label: 'Alimentação' },
  { re: /(onibus|uber|99|passagem|gasolina|metro|transporte|combustivel)/, category: 'transporte', label: 'Transporte' },
  { re: /(cinema|jogo|filme|show|netflix|spotify|lazer|passeio)/, category: 'lazer', label: 'Lazer' },
  { re: /(livro|curso|faculdade|material escolar|apostila|caneta|caderno)/, category: 'educacao', label: 'Educação' },
  { re: /(remedio|farmacia|medico|consulta|saude|academia)/, category: 'saude', label: 'Saúde' },
  { re: /(roupa|tenis|camisa|calc|vestuario)/, category: 'vestuario', label: 'Vestuário' },
  { re: /(celular|fone|notebook|computador|tecnologia|carregador)/, category: 'tecnologia', label: 'Tecnologia' },
];

const LEISURE_VERBS: Array<{ re: RegExp; kind: LeisureKind }> = [
  { re: /^quero\s+(?:assistir|ver)\s+(?:a\s+|o\s+|um\s+|uma\s+)?/, kind: 'filme' },
  { re: /^quero\s+ler\s+(?:a\s+|o\s+|um\s+|uma\s+)?/, kind: 'livro' },
  { re: /^quero\s+jogar\s+(?:a\s+|o\s+|um\s+|uma\s+)?/, kind: 'jogo' },
  { re: /^quero\s+(?:conhecer|visitar)\s+(?:a\s+|o\s+|um\s+|uma\s+)?/, kind: 'lugar' },
  { re: /^quero\s+(?:experimentar|fazer)\s+/, kind: 'atividade' },
];

const HABIT_VERBS = /(treinar|correr|caminhar|beber|ler|estudar|meditar|dormir|alongar|praticar)/;
const EVENT_HINTS = /(aula|prova|consulta|reuniao|reunião|entrevista|compromisso|consulta|igreja|encontro|almo[cç]o|jantar|evento)/;

function extractAmount(raw: string): number | null {
  const money = raw.match(/r\$\s*(\d+(?:[.,]\d{1,2})?)/i);
  const plain = raw.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila)?/i);
  const value = money?.[1] ?? plain?.[1];
  if (!value) return null;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function cleanTitle(raw: string, strip: RegExp[]): string {
  let text = raw.trim();
  for (let pass = 0; pass < 2; pass += 1) {
    for (const pattern of strip) text = text.replace(pattern, ' ');
  }
  text = text.replace(/\s+/g, ' ').replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, '').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

function eventTypeFor(normalized: string): EventItem['type'] {
  if (/prova|avaliacao|exame/.test(normalized)) return 'exam';
  if (/aula|faculdade|ifba/.test(normalized)) return 'class';
  if (/treino|academia/.test(normalized)) return 'workout';
  if (/trabalho|entrega/.test(normalized)) return 'assignment';
  return 'appointment';
}

/** Classifica a frase em um rascunho revisável. */
export function classifyCapture(raw: string, today: string = todayISO()): CaptureDraft {
  const text = raw.trim();
  const normalized = normalize(text);
  const parsed = parseTaskText(text, today);
  const base: CaptureDraft = {
    kind: 'task',
    raw: text,
    title: parsed.title,
    dueDate: parsed.dueDate,
    dueTime: parsed.dueTime,
    priority: parsed.priority,
    category: parsed.category,
    estimatedMinutes: parsed.estimatedMinutes,
    eventType: null,
    finance: null,
    leisureKind: null,
    habit: null,
    recognized: [],
    missing: [],
    question: null,
    confidence: 'alta',
  };
  if (parsed.recognized.date) base.recognized.push(`data: ${parsed.recognized.date}`);
  if (parsed.recognized.time) base.recognized.push(`horário: ${parsed.recognized.time}`);
  if (parsed.recognized.duration) base.recognized.push(`duração: ${parsed.recognized.duration}`);
  if (parsed.recognized.priority) base.recognized.push(`prioridade: ${parsed.recognized.priority}`);

  /* ------------------------------- finanças ------------------------------- */
  const isExpense = EXPENSE_WORDS.test(normalized);
  const isIncome = INCOME_WORDS.test(normalized) && !isExpense;
  if (isExpense || isIncome) {
    const amount = extractAmount(text);
    const hint = FINANCE_CATEGORY_HINTS.find((item) => item.re.test(normalized));
    const category = isIncome ? 'outros' : hint?.category ?? 'outros';
    const description = cleanTitle(text, [
      EXPENSE_WORDS, INCOME_WORDS, /r\$\s*\d+(?:[.,]\d{1,2})?/i, /\b\d+(?:[.,]\d{1,2})?\s*(?:reais|real|conto|pila)\b/i,
      /\b(?:de|do|da|com|em|no|na|para|pra)\b/gi, /\bhoje\b|\bontem\b|\bamanh[aã]\b/gi,
    ]) || (isIncome ? 'Recebimento' : 'Gasto');
    return {
      ...base,
      kind: 'finance',
      title: description,
      finance: { type: isIncome ? 'income' : 'expense', amount, category, description },
      category: 'personal',
      recognized: [
        isIncome ? 'recebimento' : 'gasto',
        amount ? `R$ ${amount.toFixed(2).replace('.', ',')}` : 'valor não informado',
        hint?.label ? `categoria: ${hint.label}` : 'categoria: Outros',
      ],
      missing: amount ? [] : ['valor'],
      question: amount ? null : 'Qual foi o valor? Sem ele não dá para lançar em Finanças.',
      confidence: amount ? 'alta' : 'baixa',
    };
  }

  /* -------------------------------- lazer -------------------------------- */
  const leisure = LEISURE_VERBS.find((item) => item.re.test(normalized));
  if (leisure) {
    const title = cleanTitle(text, [leisure.re, /^(?:a|o|um|uma|os|as)\s+/i]);
    return {
      ...base,
      kind: 'leisure',
      title: title || 'Nova ideia de lazer',
      leisureKind: leisure.kind,
      dueDate: null,
      dueTime: null,
      recognized: [`lista de lazer: ${leisure.kind}`],
      confidence: 'alta',
    };
  }

  /* -------------------------------- hábito -------------------------------- */
  const perWeek = normalized.match(/(\d{1,2}|uma|um|duas|dois|tres|quatro|cinco|seis|sete)\s*(?:x|vezes)\s*(?:por|na)\s*semana/);
  const everyDay = /\b(todos os dias|todo dia|diariamente|todo santo dia)\b/.test(normalized);
  if (HABIT_VERBS.test(normalized) && (perWeek || everyDay || /^quero\s+(?:comecar|começar|manter|criar)\b/.test(normalized))) {
    const rawCount = perWeek?.[1];
    const count = rawCount ? (NUMBER_WORDS[normalize(rawCount)] ?? Number(rawCount)) : null;
    const target = everyDay ? 7 : Math.min(7, Math.max(1, count ?? 3));
    const title = cleanTitle(text, [
      /^quero\s+(?:comecar|começar|manter|criar)\s+/i,
      /\b(?:todos os dias|todo dia|diariamente|todo santo dia)\b/gi,
      /\b(?:\d{1,2}|uma|um|duas|dois|tres|três|quatro|cinco|seis|sete)\s*(?:x|vezes)\s*(?:por|na)\s*semana\b/gi,
    ]) || 'Novo hábito';
    return {
      ...base,
      kind: 'habit',
      title,
      habit: { frequency: everyDay ? 'daily' : 'weekly', targetPerWeek: target },
      dueDate: null,
      dueTime: null,
      recognized: [`hábito ${everyDay ? 'diário' : `semanal (${target}x)`}`],
      confidence: 'alta',
    };
  }

  /* -------------------------- nota / ideia / aprender --------------------- */
  const noteSignal = /^(ideia|guardar|anota(?:r|ção|cao)?|lembrar que|quero aprender|quero estudar sobre|estudar sobre)\b/.test(normalized)
    || /\b(ideia|referencia|referência):/.test(normalized);
  if (noteSignal) {
    const title = cleanTitle(text, [/^(ideia|guardar|anota(?:r|ção|cao)?|lembrar que|quero aprender|quero estudar sobre|estudar sobre)[\s:,-]+/i]);
    const isStudy = /aprender|estudar/.test(normalized);
    return {
      ...base,
      kind: 'note',
      title: title || 'Nova anotação',
      category: isStudy ? 'study' : 'personal',
      dueDate: null,
      dueTime: null,
      recognized: [isStudy ? 'anotação de estudo' : 'anotação'],
      confidence: 'média',
    };
  }

  /* ------------------------------ compromisso ----------------------------- */
  if (EVENT_HINTS.test(normalized) && (parsed.dueTime || parsed.dueDate || /\bhoje\b|\bamanh/.test(normalized))) {
    return {
      ...base,
      kind: 'event',
      eventType: eventTypeFor(normalized),
      recognized: [...base.recognized, 'compromisso com horário'],
      dueDate: parsed.dueDate ?? today,
      confidence: 'alta',
    };
  }

  /* --------------------------- tarefa (padrão) ---------------------------- */
  if (parsed.dueDate || parsed.dueTime || parsed.estimatedMinutes || parsed.priority !== 'medium' || parsed.category !== 'personal') {
    return base;
  }

  /* --------------------- caixa de entrada quando é vago ------------------- */
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const looksActionable = /\b(comprar|fazer|enviar|pagar|estudar|revisar|ligar|marcar|terminar|entregar|ler|lavar|organizar|responder|agendar|buscar|levar)\b/.test(normalized);
  if (!looksActionable && wordCount <= 12) {
    return {
      ...base,
      kind: 'inbox',
      question: 'Parece uma ideia solta. Guardar na caixa de entrada para organizar depois?',
      confidence: 'baixa',
    };
  }

  return { ...base, dueDate: parsed.dueDate ?? today };
}

/** Linha curta do que foi entendido, para a prévia. */
export function describeCapture(draft: CaptureDraft, today: string = todayISO()): string {
  const parts: string[] = [];
  if (draft.kind === 'finance' && draft.finance) {
    if (draft.finance.amount != null) {
      parts.push(`${draft.finance.type === 'income' ? 'Recebimento' : 'Gasto'} de R$ ${draft.finance.amount.toFixed(2).replace('.', ',')}`);
    }
    parts.push(`categoria ${draft.finance.category}`);
  } else if (draft.kind === 'leisure') {
    parts.push(`lazer: ${draft.leisureKind}`);
  } else if (draft.kind === 'habit' && draft.habit) {
    parts.push(draft.habit.frequency === 'daily' ? 'hábito diário' : `hábito ${draft.habit.targetPerWeek}x por semana`);
  } else if (draft.kind === 'event') {
    if (draft.dueDate) parts.push(draft.dueDate === today ? 'hoje' : `dia ${draft.dueDate}`);
    if (draft.dueTime) parts.push(`às ${draft.dueTime}`);
  } else if (draft.kind === 'task') {
    if (draft.dueDate) parts.push(draft.dueDate === today ? 'para hoje' : `para ${draft.dueDate}`);
    if (draft.dueTime) parts.push(`às ${draft.dueTime}`);
    if (draft.estimatedMinutes) parts.push(`~${draft.estimatedMinutes} min`);
  }
  return parts.join(' · ');
}
