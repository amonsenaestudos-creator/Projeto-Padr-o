/**
 * Jogos de pausa: lógica pura, sem React e sem rede.
 *
 * A ideia é desligar a cabeça por dois ou três minutos entre blocos de estudo.
 * Nada aqui depende de internet, conta ou servidor: o baralho, as contas e as
 * medidas são calculados no aparelho e os recordes ficam numa preferência só.
 */

/* ============================== RECORDES ============================== */

export const GAME_RECORDS_KEY = 'game_records';

export interface MemoryScore {
  moves: number;
  seconds: number;
}

export interface GameRecords {
  memory: MemoryScore | null;
  reflex: number | null;
  math: number | null;
  plays: number;
}

export const EMPTY_RECORDS: GameRecords = { memory: null, reflex: null, math: null, plays: 0 };

const positive = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function parseMemory(raw: unknown): MemoryScore | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const moves = positive(row.moves);
  const seconds = positive(row.seconds);
  if (moves === null || seconds === null) return null;
  return { moves: Math.round(moves), seconds: Math.round(seconds * 10) / 10 };
}

/** Lê a preferência sem confiar no formato: valor inválido vira "sem recorde". */
export function parseGameRecords(raw: string | null | undefined): GameRecords {
  if (!raw) return { ...EMPTY_RECORDS };
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data !== 'object') return { ...EMPTY_RECORDS };
    return {
      memory: parseMemory(data.memory),
      reflex: positive(data.reflex),
      math: positive(data.math),
      plays: Math.max(0, Math.round(Number(data.plays) || 0)),
    };
  } catch {
    return { ...EMPTY_RECORDS };
  }
}

export function serializeGameRecords(records: GameRecords): string {
  return JSON.stringify(records);
}

/** Menos jogadas vence; empate vai para o tempo. */
export function betterMemory(current: MemoryScore | null, next: MemoryScore): MemoryScore {
  if (!current) return next;
  if (next.moves !== current.moves) return next.moves < current.moves ? next : current;
  return next.seconds < current.seconds ? next : current;
}

export function recordMemory(records: GameRecords, score: MemoryScore): GameRecords {
  return { ...records, memory: betterMemory(records.memory, score), plays: records.plays + 1 };
}

export function recordReflex(records: GameRecords, ms: number): GameRecords {
  const value = positive(ms);
  const reflex = value === null ? records.reflex : records.reflex === null ? Math.round(value) : Math.min(records.reflex, Math.round(value));
  return { ...records, reflex, plays: records.plays + 1 };
}

export function recordMath(records: GameRecords, score: number): GameRecords {
  const value = Math.max(0, Math.round(Number(score) || 0));
  const math = records.math === null ? value : Math.max(records.math, value);
  return { ...records, math, plays: records.plays + 1 };
}

/* ============================== MEMÓRIA ============================== */

export const MEMORY_PAIR_KEYS = ['sol', 'lua', 'folha', 'estrela', 'coracao', 'nuvem', 'fogo', 'gota'] as const;
export type MemoryPairKey = (typeof MEMORY_PAIR_KEYS)[number];

export const MEMORY_PAIR_LABEL: Record<MemoryPairKey, string> = {
  sol: 'Sol',
  lua: 'Lua',
  folha: 'Folha',
  estrela: 'Estrela',
  coracao: 'Coração',
  nuvem: 'Nuvem',
  fogo: 'Fogo',
  gota: 'Gota',
};

export interface MemoryCard {
  id: string;
  key: MemoryPairKey;
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a !== undefined && b !== undefined) {
      copy[i] = b;
      copy[j] = a;
    }
  }
  return copy;
}

/** 8 pares embaralhados = 16 cartas. Cada chave aparece exatamente duas vezes. */
export function memoryDeck(rng: () => number = Math.random): MemoryCard[] {
  const pairs = MEMORY_PAIR_KEYS.flatMap((key) => [
    { id: `${key}-a`, key },
    { id: `${key}-b`, key },
  ]);
  return shuffle(pairs, rng);
}

export const MEMORY_TOTAL_PAIRS = MEMORY_PAIR_KEYS.length;

/* ============================== REFLEXO ============================== */

/** Espera entre 1,2 s e 3,5 s: tempo suficiente para não decorar o ritmo. */
export function reflexDelay(rng: () => number = Math.random): number {
  return 1200 + Math.floor(rng() * 2300);
}

export type ReflexBand = 'excelente' | 'bom' | 'medio' | 'lento';

export function reflexBand(ms: number): ReflexBand {
  if (ms < 200) return 'excelente';
  if (ms < 270) return 'bom';
  if (ms < 380) return 'medio';
  return 'lento';
}

export const REFLEX_BAND_LABEL: Record<ReflexBand, string> = {
  excelente: 'Excelente',
  bom: 'Bom',
  medio: 'Na média',
  lento: 'Vale descansar',
};

export const REFLEX_ROUNDS = 5;

export function reflexAverage(times: number[]): number | null {
  const valid = times.filter((t) => Number.isFinite(t) && t > 0);
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((sum, t) => sum + t, 0) / valid.length);
}

/* ============================== CÁLCULO ============================== */

export type MathOp = '+' | '−' | '×';

export interface MathQuestion {
  prompt: string;
  answer: number;
  options: number[];
}

const randInt = (min: number, max: number, rng: () => number) => min + Math.floor(rng() * (max - min + 1));

function buildOptions(answer: number, rng: () => number): number[] {
  const values = new Set<number>([answer]);
  const deltas = [1, 2, 3, 5, 10, -1, -2, -3, -5, -10];
  let guard = 0;
  while (values.size < 4 && guard < 200) {
    const delta = deltas[Math.floor(rng() * deltas.length)] ?? 1;
    const candidate = answer + delta;
    if (candidate >= 0) values.add(candidate);
    guard += 1;
  }
  let extra = answer + 4;
  while (values.size < 4) {
    values.add(extra);
    extra += 1;
  }
  return shuffle([...values], rng);
}

/** Conta de cabeça, com alternativas: funciona no toque e no teclado. */
export function makeMathQuestion(rng: () => number = Math.random): MathQuestion {
  const roll = rng();
  const op: MathOp = roll < 0.4 ? '+' : roll < 0.75 ? '−' : '×';
  let a = 0;
  let b = 0;
  let answer = 0;
  if (op === '+') {
    a = randInt(11, 79, rng);
    b = randInt(4, 29, rng);
    answer = a + b;
  } else if (op === '−') {
    a = randInt(25, 99, rng);
    b = randInt(3, 24, rng);
    answer = a - b;
  } else {
    a = randInt(2, 12, rng);
    b = randInt(2, 9, rng);
    answer = a * b;
  }
  return { prompt: `${a} ${op} ${b}`, answer, options: buildOptions(answer, rng) };
}

export const MATH_ROUND_SECONDS = 60;

export function mathScoreLabel(score: number | null): string {
  if (score === null) return 'Sem recorde';
  if (score === 1) return '1 acerto em 60 s';
  return `${score} acertos em 60 s`;
}
