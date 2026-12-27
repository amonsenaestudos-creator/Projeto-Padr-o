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
  sequence: number | null;
  hangman: number | null;
  anagram: number | null;
  /** Menor número de rodadas para vencer uma partida de jokenpô (melhor de 3). */
  jokenpo: number | null;
  /** Maior número de acertos em 10 rodadas de maior ou menor. */
  highlow: number | null;
  /** Menor tempo (em segundos) para concluir um Sudoku. */
  sudoku: number | null;
  /** Menor tempo (em segundos) para limpar o campo minado. */
  minesweeper: number | null;
  plays: number;
}

export const EMPTY_RECORDS: GameRecords = {
  memory: null, reflex: null, math: null, sequence: null, hangman: null, anagram: null,
  jokenpo: null, highlow: null, sudoku: null, minesweeper: null, plays: 0,
};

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
      sequence: positive(data.sequence),
      hangman: positive(data.hangman),
      anagram: positive(data.anagram),
      jokenpo: positive(data.jokenpo),
      highlow: positive(data.highlow),
      sudoku: positive(data.sudoku),
      minesweeper: positive(data.minesweeper),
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

const bestOf = (current: number | null, value: unknown): number | null => {
  const next = positive(value);
  if (next === null) return current;
  const rounded = Math.round(next);
  return current === null ? rounded : Math.max(current, rounded);
};

export function recordSequence(records: GameRecords, level: number): GameRecords {
  return { ...records, sequence: bestOf(records.sequence, level), plays: records.plays + 1 };
}

export function recordHangman(records: GameRecords, solved: number): GameRecords {
  return { ...records, hangman: bestOf(records.hangman, solved), plays: records.plays + 1 };
}

export function recordAnagram(records: GameRecords, solved: number): GameRecords {
  return { ...records, anagram: bestOf(records.anagram, solved), plays: records.plays + 1 };
}

/** Jokenpô: vale o menor número de rodadas para vencer a partida (só vitórias). */
export function recordJokenpo(records: GameRecords, rounds: number): GameRecords {
  const value = positive(rounds);
  const jokenpo = value === null ? records.jokenpo : records.jokenpo === null ? Math.round(value) : Math.min(records.jokenpo, Math.round(value));
  return { ...records, jokenpo, plays: records.plays + 1 };
}

/** Maior ou menor: vale o maior número de acertos nas 10 rodadas. */
export function recordHighLow(records: GameRecords, hits: number): GameRecords {
  return { ...records, highlow: bestOf(records.highlow, hits), plays: records.plays + 1 };
}

const bestTime = (current: number | null, seconds: number): number | null => {
  const value = positive(seconds);
  if (value === null) return current;
  const rounded = Math.max(1, Math.round(value));
  return current === null ? rounded : Math.min(current, rounded);
};

/** Sudoku: vale o menor tempo de conclusão. */
export function recordSudoku(records: GameRecords, seconds: number): GameRecords {
  return { ...records, sudoku: bestTime(records.sudoku, seconds), plays: records.plays + 1 };
}

/** Campo minado: vale o menor tempo para limpar o tabuleiro. */
export function recordMinesweeper(records: GameRecords, seconds: number): GameRecords {
  return { ...records, minesweeper: bestTime(records.minesweeper, seconds), plays: records.plays + 1 };
}

/* ============================== JOKENPÔ ============================== */

export const RPS_MOVES = ['pedra', 'papel', 'tesoura'] as const;
export type RpsMove = (typeof RPS_MOVES)[number];

export const RPS_LABEL: Record<RpsMove, string> = {
  pedra: 'Pedra', papel: 'Papel', tesoura: 'Tesoura',
};

export function rpsCpuMove(rng: () => number = Math.random): RpsMove {
  const index = Math.min(RPS_MOVES.length - 1, Math.floor(rng() * RPS_MOVES.length));
  return RPS_MOVES[index] ?? 'pedra';
}

/** Resultado do ponto de vista de quem joga. */
export function rpsWinner(player: RpsMove, cpu: RpsMove): 'player' | 'cpu' | 'tie' {
  if (player === cpu) return 'tie';
  if ((player === 'pedra' && cpu === 'tesoura') || (player === 'papel' && cpu === 'pedra') || (player === 'tesoura' && cpu === 'papel')) return 'player';
  return 'cpu';
}

export const RPS_TARGET_WINS = 3;

/* =========================== MAIOR OU MENOR =========================== */

export const HIGH_LOW_ROUNDS = 10;
export const HIGH_LOW_MAX_CARD = 13;

/** Carta de 1 a 13 (ás a rei), sem naipe. */
export function highLowCard(rng: () => number = Math.random): number {
  return randInt(1, HIGH_LOW_MAX_CARD, rng);
}

/** A próxima carta é maior, menor ou empatada em relação à anterior? */
export function highLowVerdict(previous: number, next: number): 'higher' | 'lower' | 'tie' {
  if (next > previous) return 'higher';
  if (next < previous) return 'lower';
  return 'tie';
}

/** Empate conta como erro, então `tie` nunca acerta. */
export function highLowCorrect(guess: 'higher' | 'lower', previous: number, next: number): boolean {
  const verdict = highLowVerdict(previous, next);
  return verdict !== 'tie' && verdict === guess;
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

/* ============================== SEQUÊNCIA ============================== */

export const SIMON_PADS = ['verde', 'amarelo', 'azul', 'vermelho'] as const;
export type SimonPad = (typeof SIMON_PADS)[number];

export const SIMON_PAD_LABEL: Record<SimonPad, string> = {
  verde: 'Verde',
  amarelo: 'Amarelo',
  azul: 'Azul',
  vermelho: 'Vermelho',
};

export function randomPad(rng: () => number = Math.random): SimonPad {
  const index = Math.min(SIMON_PADS.length - 1, Math.floor(rng() * SIMON_PADS.length));
  return SIMON_PADS[index] ?? 'verde';
}

/** Cada nível acrescenta um passo ao padrão, sem apagar os anteriores. */
export function nextSimonSequence(current: SimonPad[], rng: () => number = Math.random): SimonPad[] {
  return [...current, randomPad(rng)];
}

export function simonScoreLabel(level: number | null): string {
  if (level === null) return 'Sem recorde';
  return `Nível ${level}`;
}

/* ================================ FORCA =============================== */

export interface HangmanWord {
  word: string;
  hint: string;
}

/** Palavras sem acento e sem cedilha: a pessoa digita no teclado comum. */
export const HANGMAN_WORDS: HangmanWord[] = [
  { word: 'CANETA', hint: 'Objeto de escrever' },
  { word: 'AGENDA', hint: 'Onde ficam os compromissos' },
  { word: 'PROVA', hint: 'Avaliação da disciplina' },
  { word: 'ROTINA', hint: 'O que se repete todo dia' },
  { word: 'MUSICA', hint: 'Arte do som' },
  { word: 'BIBLIOTECA', hint: 'Lugar de livros (e de silêncio)' },
  { word: 'TRABALHO', hint: 'Entrega com prazo' },
  { word: 'HABITO', hint: 'Repetição que vira costume' },
  { word: 'FINANCAS', hint: 'Contas, gastos e metas' },
  { word: 'PROJETO', hint: 'Ideia com etapas' },
  { word: 'ESTUDO', hint: 'Tempo com o caderno aberto' },
  { word: 'MOCHILA', hint: 'Vai nas costas para a aula' },
  { word: 'CADERNO', hint: 'Folhas para anotar' },
  { word: 'DESCANSO', hint: 'Pausa de verdade' },
  { word: 'OBJETIVO', hint: 'Onde você quer chegar' },
  { word: 'CALENDARIO', hint: 'Organiza os dias do mês' },
];

export const HANGMAN_MAX_ERRORS = 6;
export const HANGMAN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function pickHangmanWord(rng: () => number = Math.random, exclude?: string): HangmanWord {
  const pool = HANGMAN_WORDS.filter((item) => item.word !== exclude);
  const list = pool.length > 0 ? pool : HANGMAN_WORDS;
  const index = Math.min(list.length - 1, Math.floor(rng() * list.length));
  return list[index] ?? HANGMAN_WORDS[0]!;
}

export function hangmanWrongLetters(word: string, guessed: string[]): string[] {
  const target = word.toUpperCase();
  return guessed.map((letter) => letter.toUpperCase()).filter((letter) => !target.includes(letter));
}

export function hangmanSolved(word: string, guessed: string[]): boolean {
  const target = word.toUpperCase();
  const set = new Set(guessed.map((letter) => letter.toUpperCase()));
  return [...target].every((letter) => set.has(letter));
}

/** "A _ E _ _" com as letras já descobertas. */
export function maskWord(word: string, guessed: string[]): string {
  const set = new Set(guessed.map((letter) => letter.toUpperCase()));
  return [...word.toUpperCase()].map((letter) => (set.has(letter) ? letter : '_')).join(' ');
}

/* ============================== ANAGRAMA ============================== */

export const ANAGRAM_WORDS: HangmanWord[] = [
  { word: 'ESCOLA', hint: 'Lugar de aula' },
  { word: 'LIVRO', hint: 'Tem páginas e capa' },
  { word: 'AMIGO', hint: 'Quem fica do seu lado' },
  { word: 'FAMILIA', hint: 'Casa e parentes' },
  { word: 'SAUDE', hint: 'Sem ela, nada rende' },
  { word: 'TEMPO', hint: 'O que nunca sobra' },
  { word: 'IDEIA', hint: 'Nasce do nada e vira projeto' },
  { word: 'FUTURO', hint: 'O que ainda vai acontecer' },
  { word: 'CIDADE', hint: 'Tem ruas e bairros' },
  { word: 'TRABALHO', hint: 'Ocupa o dia (ou a noite)' },
  { word: 'CANETA', hint: 'Escreve e apaga o erro' },
  { word: 'JANELA', hint: 'Deixa entrar luz' },
  { word: 'CAMINHO', hint: 'Leva de um ponto a outro' },
  { word: 'ROTINA', hint: 'Repete sem pedir licença' },
  { word: 'MUSICA', hint: 'Entra pelo ouvido' },
  { word: 'PLANETA', hint: 'A Terra é um' },
];

export const ANAGRAM_SECONDS = 60;

export function pickAnagramWord(rng: () => number = Math.random, exclude?: string): HangmanWord {
  const pool = ANAGRAM_WORDS.filter((item) => item.word !== exclude);
  const list = pool.length > 0 ? pool : ANAGRAM_WORDS;
  const index = Math.min(list.length - 1, Math.floor(rng() * list.length));
  return list[index] ?? ANAGRAM_WORDS[0]!;
}

/** Embaralha as letras e garante que o resultado não seja a própria palavra. */
export function scrambleWord(word: string, rng: () => number = Math.random): string {
  const letters = [...word.toUpperCase()];
  if (letters.length < 2) return word.toUpperCase();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const mixed = shuffle(letters, rng).join('');
    if (mixed !== word.toUpperCase()) return mixed;
  }
  // Fallback determinístico para palavra com letras repetidas.
  return `${letters.slice(1).join('')}${letters[0]}`;
}

/** Compara sem acento, sem espaço e sem diferenciar maiúscula. */
export function anagramSolved(word: string, guess: string): boolean {
  const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').toUpperCase();
  return norm(word) === norm(guess);
}
