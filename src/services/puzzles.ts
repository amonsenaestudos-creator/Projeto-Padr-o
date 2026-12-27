/**
 * Passatempos de lógica puros (sem React, sem rede): Sudoku e Campo minado.
 * Tudo é gerado no aparelho com um gerador aleatório com semente, então os
 * testes conseguem repetir a mesma partida.
 */

export type Rng = () => number;

/** Gerador determinístico pequeno (mulberry32), com retorno em [0, 1). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: T[], rng: Rng): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/* ================================= SUDOKU ================================= */

export const SUDOKU_SIZE = 9;
export const SUDOKU_CELLS = 81;

export interface SudokuPuzzle {
  /** 81 casas, 0 = vazia. */
  puzzle: number[];
  /** Solução completa (81 casas, 1..9). */
  solution: number[];
}

function boxIndex(row: number, col: number): number {
  return Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

function canPlace(board: number[], index: number, value: number): boolean {
  const row = Math.floor(index / 9);
  const col = index % 9;
  for (let i = 0; i < 9; i++) {
    const r = row * 9 + i;
    const c = i * 9 + col;
    if (r !== index && board[r] === value) return false;
    if (c !== index && board[c] === value) return false;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) {
      const idx = r * 9 + c;
      if (idx !== index && board[idx] === value) return false;
    }
  }
  return true;
}

function fillBoard(board: number[], rng: Rng): boolean {
  const index = board.indexOf(0);
  if (index === -1) return true;
  for (const value of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)) {
    if (canPlace(board, index, value)) {
      board[index] = value;
      if (fillBoard(board, rng)) return true;
      board[index] = 0;
    }
  }
  return false;
}

function countSolutions(board: number[], limit: number): number {
  const index = board.indexOf(0);
  if (index === -1) return 1;
  let total = 0;
  for (let value = 1; value <= 9; value++) {
    if (!canPlace(board, index, value)) continue;
    board[index] = value;
    total += countSolutions(board, limit - total);
    board[index] = 0;
    if (total >= limit) break;
  }
  return total;
}

/** Conta soluções até `limit` (usado para garantir que o Sudoku tem solução única). */
export function countSudokuSolutions(board: number[], limit = 2): number {
  return countSolutions([...board], limit);
}

/**
 * Gera um Sudoku 9x9 com solução única, removendo `holes` casas (padrão 40).
 * A remoção é conservadora: só tira uma casa se a solução continuar única.
 */
export function generateSudoku(rng: Rng = Math.random, holes = 40): SudokuPuzzle {
  const solution: number[] = new Array(SUDOKU_CELLS).fill(0);
  fillBoard(solution, rng);
  const puzzle = [...solution];
  let removed = 0;
  for (const index of shuffled(Array.from({ length: SUDOKU_CELLS }, (_, i) => i), rng)) {
    if (removed >= holes) break;
    const backup = puzzle[index]!;
    puzzle[index] = 0;
    if (countSudokuSolutions(puzzle, 2) !== 1) puzzle[index] = backup;
    else removed++;
  }
  return { puzzle, solution };
}

/** Casas que repetem um número na mesma linha, coluna ou bloco 3x3. */
export function sudokuConflicts(board: number[]): boolean[] {
  const conflicts = new Array<boolean>(SUDOKU_CELLS).fill(false);
  const markGroup = (indices: number[]) => {
    const seen = new Map<number, number[]>();
    for (const idx of indices) {
      const value = board[idx] ?? 0;
      if (value < 1 || value > 9) continue;
      const list = seen.get(value) ?? [];
      list.push(idx);
      seen.set(value, list);
    }
    for (const list of seen.values()) {
      if (list.length > 1) for (const idx of list) conflicts[idx] = true;
    }
  };
  for (let row = 0; row < 9; row++) markGroup(Array.from({ length: 9 }, (_, c) => row * 9 + c));
  for (let col = 0; col < 9; col++) markGroup(Array.from({ length: 9 }, (_, r) => r * 9 + col));
  for (let box = 0; box < 9; box++) {
    const indices: number[] = [];
    const br = Math.floor(box / 3) * 3;
    const bc = (box % 3) * 3;
    for (let r = br; r < br + 3; r++) for (let c = bc; c < bc + 3; c++) indices.push(r * 9 + c);
    markGroup(indices);
  }
  return conflicts;
}

/** Resolvido = sem zeros e sem conflitos. */
export function isSudokuSolved(board: number[]): boolean {
  if (board.length !== SUDOKU_CELLS || board.some((v) => v < 1 || v > 9)) return false;
  return sudokuConflicts(board).every((c) => !c);
}

/* ============================== CAMPO MINADO ============================== */

export const MINE_ROWS = 9;
export const MINE_COLS = 9;
export const MINE_COUNT = 10;

export interface MinesweeperState {
  rows: number;
  cols: number;
  mineCount: number;
  /** true onde há mina. */
  mines: boolean[];
  /** true onde já foi aberto. */
  revealed: boolean[];
  /** true onde há bandeira. */
  flagged: boolean[];
  /** Número de minas vizinhas de cada casa. */
  counts: number[];
  /** Índice da mina que encerrou a partida, ou null. */
  explodedAt: number | null;
  lost: boolean;
  won: boolean;
}

/** Índices vizinhos (até 8) de uma casa. */
export function mineNeighbors(index: number, rows: number, cols: number): number[] {
  const row = Math.floor(index / cols);
  const col = index % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
      out.push(r * cols + c);
    }
  }
  return out;
}

/**
 * Cria um tabuleiro. A primeira casa aberta nunca é mina: se preciso, as minas
 * são sorteadas entre as outras casas (a posição só é decidida em `first`).
 */
export function createMinesweeper(seed: number | Rng = Math.random, rows = MINE_ROWS, cols = MINE_COLS, mineCount = MINE_COUNT): MinesweeperState {
  const rng: Rng = typeof seed === 'function' ? seed : seededRng(seed);
  const safeMines = Math.max(0, Math.min(mineCount, rows * cols - 1));
  const pool = Array.from({ length: rows * cols }, (_, i) => i);
  const mines = new Array<boolean>(rows * cols).fill(false);
  for (let i = 0; i < safeMines; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
    mines[pool[i]!] = true;
  }
  return buildState(rows, cols, safeMines, mines);
}

/** Estado inicial sem minas ainda definidas (a primeira jogada decide). */
export function createEmptyMinesweeper(rows = MINE_ROWS, cols = MINE_COLS, mineCount = MINE_COUNT): MinesweeperState {
  const total = rows * cols;
  const mines = new Array<boolean>(total).fill(false);
  const safeMines = Math.max(0, Math.min(mineCount, total - 1));
  return { ...buildState(rows, cols, safeMines, mines), counts: new Array<number>(total).fill(0) };
}

/** Reposiciona as minas evitando a casa `safe` (primeira jogada). */
export function placeMines(state: MinesweeperState, safe: number, seed: number | Rng = Math.random): MinesweeperState {
  const rng: Rng = typeof seed === 'function' ? seed : seededRng(seed);
  const total = state.rows * state.cols;
  const pool = Array.from({ length: total }, (_, i) => i).filter((i) => i !== safe);
  const mines = new Array<boolean>(total).fill(false);
  const count = Math.max(0, Math.min(state.mineCount, pool.length));
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
    mines[pool[i]!] = true;
  }
  // Preserva bandeiras já colocadas antes da primeira abertura.
  return { ...buildState(state.rows, state.cols, count, mines), flagged: [...state.flagged] };
}

function buildState(rows: number, cols: number, mineCount: number, mines: boolean[]): MinesweeperState {
  const total = rows * cols;
  const counts = new Array<number>(total).fill(0);
  for (let i = 0; i < total; i++) {
    if (mines[i]) counts[i] = -1;
    else counts[i] = mineNeighbors(i, rows, cols).filter((n) => mines[n]).length;
  }
  return {
    rows, cols, mineCount, mines, counts,
    revealed: new Array<boolean>(total).fill(false),
    flagged: new Array<boolean>(total).fill(false),
    explodedAt: null, lost: false, won: false,
  };
}

function checkWin(state: MinesweeperState): boolean {
  for (let i = 0; i < state.revealed.length; i++) {
    if (!state.mines[i] && !state.revealed[i]) return false;
  }
  return true;
}

/** Marca/desmarca bandeira numa casa fechada. Não altera casa já aberta. */
export function toggleMineFlag(state: MinesweeperState, index: number): MinesweeperState {
  if (state.lost || state.won) return state;
  if (index < 0 || index >= state.revealed.length) return state;
  if (state.revealed[index]) return state;
  const flagged = [...state.flagged];
  flagged[index] = !flagged[index];
  return { ...state, flagged };
}

/**
 * Abre uma casa. Zera vizinhas vazias em cascata. Bandeira bloqueia a abertura.
 * Se a casa já foi aberta, nada muda.
 */
export function revealMine(state: MinesweeperState, index: number): MinesweeperState {
  if (state.lost || state.won) return state;
  if (index < 0 || index >= state.revealed.length) return state;
  if (state.revealed[index] || state.flagged[index]) return state;
  const revealed = [...state.revealed];
  if (state.mines[index]) {
    revealed[index] = true;
    return { ...state, revealed, explodedAt: index, lost: true };
  }
  const stack = [index];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (revealed[current] || state.flagged[current]) continue;
    revealed[current] = true;
    if (state.counts[current] === 0) {
      for (const n of mineNeighbors(current, state.rows, state.cols)) {
        if (!revealed[n] && !state.mines[n]) stack.push(n);
      }
    }
  }
  const next: MinesweeperState = { ...state, revealed };
  return checkWin(next) ? { ...next, won: true } : next;
}

/** Casas restantes = minas menos bandeiras (nunca negativo). */
export function minesRemaining(state: MinesweeperState): number {
  return Math.max(0, state.mineCount - state.flagged.filter(Boolean).length);
}
