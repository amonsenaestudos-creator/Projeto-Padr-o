import { describe, expect, it } from 'vitest';
import {
  MINE_COLS, MINE_COUNT, MINE_ROWS, countSudokuSolutions, createEmptyMinesweeper, createMinesweeper,
  generateSudoku, isSudokuSolved, mineNeighbors, minesRemaining, placeMines, revealMine, seededRng,
  sudokuConflicts, toggleMineFlag,
} from './puzzles';

describe('Sudoku', () => {
  it('gera tabuleiro 9x9 com solução única e casas vazias', () => {
    const { puzzle, solution } = generateSudoku(seededRng(42), 40);
    expect(puzzle).toHaveLength(81);
    expect(solution).toHaveLength(81);
    expect(isSudokuSolved(solution)).toBe(true);
    expect(puzzle.filter((v) => v === 0)).toHaveLength(40);
    expect(countSudokuSolutions(puzzle, 2)).toBe(1);
    // Toda casa dada bate com a solução.
    puzzle.forEach((v, i) => { if (v !== 0) expect(v).toBe(solution[i]); });
  });

  it('marca conflitos de linha, coluna e bloco e reconhece o resolvido', () => {
    const empty = new Array<number>(81).fill(0);
    expect(sudokuConflicts(empty).every((c) => !c)).toBe(true);
    const board = [...empty];
    board[0] = 5; board[1] = 5; // mesma linha
    board[9] = 5; // mesma coluna/bloco
    board[40] = 5; // outra linha, outra coluna, outro bloco: sem conflito
    const conflicts = sudokuConflicts(board);
    expect(conflicts[0]).toBe(true);
    expect(conflicts[1]).toBe(true);
    expect(conflicts[9]).toBe(true);
    expect(conflicts[40]).toBe(false);
    expect(isSudokuSolved(board)).toBe(false);
    expect(isSudokuSolved(empty)).toBe(false);
  });
});

describe('Campo minado', () => {
  it('cria tabuleiro 9x9 com 10 minas e contagens coerentes', () => {
    const state = createMinesweeper(7);
    expect(state.rows).toBe(MINE_ROWS);
    expect(state.cols).toBe(MINE_COLS);
    expect(state.mines.filter(Boolean)).toHaveLength(MINE_COUNT);
    // Contagem de cada casa segura = número de vizinhas com mina.
    state.counts.forEach((count, i) => {
      if (state.mines[i]) expect(count).toBe(-1);
      else expect(count).toBe(mineNeighbors(i, state.rows, state.cols).filter((n) => state.mines[n]).length);
    });
  });

  it('primeira jogada nunca é mina e abre em cascata', () => {
    let state = createEmptyMinesweeper(5, 5, 3);
    state = placeMines(state, 12, 3);
    state = revealMine(state, 12);
    expect(state.mines[12]).toBe(false);
    expect(state.revealed[12]).toBe(true);
    expect(state.lost).toBe(false);
    // Abrir uma mina encerra a partida com derrota.
    const mineIndex = state.mines.findIndex(Boolean);
    const lost = revealMine(state, mineIndex);
    expect(lost.lost).toBe(true);
    expect(lost.explodedAt).toBe(mineIndex);
  });

  it('bandeira bloqueia a abertura e vitória acontece ao abrir todas as casas seguras', () => {
    let state = createMinesweeper(11, 3, 3, 1);
    const mine = state.mines.findIndex(Boolean);
    const safe = state.mines.findIndex((m) => !m);
    state = toggleMineFlag(state, safe);
    expect(state.flagged[safe]).toBe(true);
    expect(minesRemaining(state)).toBe(0);
    expect(revealMine(state, safe).revealed[safe]).toBe(false);
    state = toggleMineFlag(state, safe);
    expect(minesRemaining(state)).toBe(1);
    // Abre todas as casas seguras e vence.
    for (let i = 0; i < state.revealed.length; i++) {
      if (i !== mine) state = revealMine(state, i);
    }
    expect(state.won).toBe(true);
    expect(state.lost).toBe(false);
  });
});
