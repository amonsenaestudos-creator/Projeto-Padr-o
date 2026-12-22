import { describe, expect, it } from 'vitest';
import {
  EMPTY_RECORDS, MEMORY_PAIR_KEYS, betterMemory, makeMathQuestion, mathScoreLabel, memoryDeck,
  parseGameRecords, recordMath, recordMemory, recordReflex, reflexAverage, reflexBand, serializeGameRecords,
} from './miniGames';

/** Gerador determinístico só para o teste. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('recordes dos jogos', () => {
  it('ignora preferência vazia ou quebrada', () => {
    expect(parseGameRecords(undefined)).toEqual(EMPTY_RECORDS);
    expect(parseGameRecords('{isso não é json')).toEqual(EMPTY_RECORDS);
    expect(parseGameRecords('{"memory":{"moves":-3,"seconds":0},"reflex":"x","math":12,"plays":4}')).toEqual({
      memory: null, reflex: null, math: 12, plays: 4,
    });
  });

  it('vai e volta do formato salvo', () => {
    const records = { memory: { moves: 12, seconds: 41.5 }, reflex: 214, math: 19, plays: 7 };
    expect(parseGameRecords(serializeGameRecords(records))).toEqual(records);
  });

  it('só troca o recorde da memória quando é melhor', () => {
    expect(betterMemory(null, { moves: 20, seconds: 60 })).toEqual({ moves: 20, seconds: 60 });
    expect(betterMemory({ moves: 20, seconds: 60 }, { moves: 24, seconds: 30 })).toEqual({ moves: 20, seconds: 60 });
    expect(betterMemory({ moves: 20, seconds: 60 }, { moves: 18, seconds: 90 })).toEqual({ moves: 18, seconds: 90 });
    expect(betterMemory({ moves: 20, seconds: 60 }, { moves: 20, seconds: 42 })).toEqual({ moves: 20, seconds: 42 });
  });

  it('conta partidas e mantém o melhor resultado em cada jogo', () => {
    let records = EMPTY_RECORDS;
    records = recordMemory(records, { moves: 18, seconds: 50 });
    records = recordMemory(records, { moves: 22, seconds: 40 });
    records = recordReflex(records, 260);
    records = recordReflex(records, 210);
    records = recordMath(records, 11);
    records = recordMath(records, 8);
    expect(records.memory).toEqual({ moves: 18, seconds: 50 });
    expect(records.reflex).toBe(210);
    expect(records.math).toBe(11);
    expect(records.plays).toBe(6);
    expect(mathScoreLabel(records.math)).toBe('11 acertos em 60 s');
    expect(mathScoreLabel(null)).toBe('Sem recorde');
  });
});

describe('jogo da memória', () => {
  it('monta 16 cartas com dois exemplares de cada par', () => {
    const deck = memoryDeck(seeded(7));
    expect(deck).toHaveLength(MEMORY_PAIR_KEYS.length * 2);
    expect(new Set(deck.map((card) => card.id)).size).toBe(deck.length);
    for (const key of MEMORY_PAIR_KEYS) {
      expect(deck.filter((card) => card.key === key)).toHaveLength(2);
    }
  });

  it('embaralha de fato a ordem', () => {
    const first = memoryDeck(seeded(1)).map((card) => card.id).join(',');
    const second = memoryDeck(seeded(2)).map((card) => card.id).join(',');
    expect(first).not.toBe(second);
  });
});

describe('jogo de cálculo', () => {
  it('sempre oferece quatro alternativas distintas, incluindo a resposta certa', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const question = makeMathQuestion(seeded(seed));
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options).toContain(question.answer);
      expect(question.options.every((option) => option >= 0)).toBe(true);
    }
  });

  it('a conta do enunciado bate com a resposta guardada', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const question = makeMathQuestion(seeded(seed));
      const [a, op, b] = question.prompt.split(' ');
      const left = Number(a);
      const right = Number(b);
      const expected = op === '+' ? left + right : op === '−' ? left - right : left * right;
      expect(expected).toBe(question.answer);
    }
  });
});

describe('jogo de reflexo', () => {
  it('calcula a média só com tempos válidos', () => {
    expect(reflexAverage([])).toBeNull();
    expect(reflexAverage([0, -10])).toBeNull();
    expect(reflexAverage([200, 250, 300])).toBe(250);
  });

  it('classifica o tempo em faixas legíveis', () => {
    expect(reflexBand(180)).toBe('excelente');
    expect(reflexBand(250)).toBe('bom');
    expect(reflexBand(320)).toBe('medio');
    expect(reflexBand(500)).toBe('lento');
  });
});
