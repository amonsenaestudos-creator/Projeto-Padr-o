import { describe, expect, it } from 'vitest';
import {
  ANAGRAM_WORDS, EMPTY_RECORDS, HANGMAN_MAX_ERRORS, HANGMAN_WORDS, MEMORY_PAIR_KEYS, SIMON_PADS,
  anagramSolved, betterMemory, hangmanSolved, hangmanWrongLetters, makeMathQuestion, maskWord, mathScoreLabel,
  memoryDeck, nextSimonSequence, parseGameRecords, pickAnagramWord, pickHangmanWord, recordAnagram, recordHangman,
  recordMath, recordMemory, recordReflex, recordSequence, reflexAverage, reflexBand, scrambleWord, serializeGameRecords,
  highLowCard, highLowCorrect, highLowVerdict, recordHighLow, recordJokenpo, rpsCpuMove, rpsWinner,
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
      memory: null, reflex: null, math: 12, sequence: null, hangman: null, anagram: null, jokenpo: null, highlow: null,
      sudoku: null, minesweeper: null, plays: 4,
    });
  });

  it('vai e volta do formato salvo', () => {
    const records = {
      memory: { moves: 12, seconds: 41.5 }, reflex: 214, math: 19,
      sequence: 7, hangman: 4, anagram: 11, jokenpo: 4, highlow: 8, sudoku: 180, minesweeper: 95, plays: 7,
    };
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


describe('sequência de padrão', () => {
  it('cresce um passo por nível, sempre com um pad válido', () => {
    let sequence: ReturnType<typeof nextSimonSequence> = [];
    for (let level = 1; level <= 6; level += 1) {
      sequence = nextSimonSequence(sequence, seeded(level));
      expect(sequence).toHaveLength(level);
      expect(sequence.every((pad) => SIMON_PADS.includes(pad))).toBe(true);
    }
  });

  it('mantém os passos anteriores', () => {
    const first = nextSimonSequence([], seeded(3));
    const second = nextSimonSequence(first, seeded(4));
    expect(second.slice(0, 1)).toEqual(first);
  });
});

describe('forca', () => {
  it('esconde as letras ainda não descobertas', () => {
    expect(maskWord('PROVA', ['P', 'A'])).toBe('P _ _ _ A');
    expect(maskWord('PROVA', ['P', 'R', 'O', 'V', 'A'])).toBe('P R O V A');
  });

  it('sabe quando a palavra foi resolvida e quantos erros existem', () => {
    expect(hangmanSolved('PROVA', ['p', 'r', 'o', 'v'])).toBe(false);
    expect(hangmanSolved('PROVA', ['p', 'r', 'o', 'v', 'a'])).toBe(true);
    expect(hangmanWrongLetters('PROVA', ['P', 'X', 'Z'])).toEqual(['X', 'Z']);
    expect(HANGMAN_MAX_ERRORS).toBe(6);
  });

  it('sorteia palavra sem repetir a anterior', () => {
    const first = pickHangmanWord(seeded(5));
    const second = pickHangmanWord(seeded(5), first.word);
    expect(second.word).not.toBe(first.word);
    expect(HANGMAN_WORDS.length).toBeGreaterThan(10);
  });
});

describe('anagrama', () => {
  it('embaralha mantendo exatamente as mesmas letras', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const word = pickAnagramWord(seeded(seed)).word;
      const mixed = scrambleWord(word, seeded(seed + 100));
      expect(mixed).not.toBe(word);
      expect([...mixed].sort().join('')).toBe([...word].sort().join(''));
    }
  });

  it('aceita resposta com acento ou espaço e recusa troca de letra', () => {
    expect(anagramSolved('MUSICA', 'música')).toBe(true);
    expect(anagramSolved('FAMILIA', 'FAMÍLIA')).toBe(true);
    expect(anagramSolved('MUSICA', 'MUSICO')).toBe(false);
    expect(ANAGRAM_WORDS.length).toBeGreaterThan(10);
  });
});

describe('recordes dos jogos novos', () => {
  it('guarda o melhor nível, a melhor sequência de forca e o melhor anagrama', () => {
    let records = EMPTY_RECORDS;
    records = recordSequence(records, 4);
    records = recordSequence(records, 2);
    records = recordHangman(records, 3);
    records = recordHangman(records, 5);
    records = recordAnagram(records, 6);
    records = recordAnagram(records, 2);
    expect(records.sequence).toBe(4);
    expect(records.hangman).toBe(5);
    expect(records.anagram).toBe(6);
    expect(records.plays).toBe(6);
  });
});

describe('jokenpô e maior ou menor', () => {
  it('segue as regras de pedra, papel e tesoura', () => {
    expect(rpsWinner('pedra', 'tesoura')).toBe('player');
    expect(rpsWinner('papel', 'pedra')).toBe('player');
    expect(rpsWinner('tesoura', 'papel')).toBe('player');
    expect(rpsWinner('pedra', 'papel')).toBe('cpu');
    expect(rpsWinner('tesoura', 'pedra')).toBe('cpu');
    expect(rpsWinner('papel', 'tesoura')).toBe('cpu');
    expect(rpsWinner('pedra', 'pedra')).toBe('tie');
    expect(['pedra', 'papel', 'tesoura']).toContain(rpsCpuMove(() => 0.99));
  });

  it('guarda só a vitória mais rápida e o melhor placar de maior ou menor', () => {
    let records = EMPTY_RECORDS;
    records = recordJokenpo(records, 5);
    records = recordJokenpo(records, 3);
    records = recordJokenpo(records, 4);
    records = recordHighLow(records, 6);
    records = recordHighLow(records, 9);
    records = recordHighLow(records, 2);
    expect(records.jokenpo).toBe(3);
    expect(records.highlow).toBe(9);
    expect(records.plays).toBe(6);
  });

  it('compara cartas e trata empate como erro', () => {
    expect(highLowVerdict(5, 9)).toBe('higher');
    expect(highLowVerdict(5, 2)).toBe('lower');
    expect(highLowVerdict(5, 5)).toBe('tie');
    expect(highLowCorrect('higher', 5, 9)).toBe(true);
    expect(highLowCorrect('lower', 5, 2)).toBe(true);
    expect(highLowCorrect('higher', 5, 5)).toBe(false);
    expect(highLowCorrect('lower', 5, 5)).toBe(false);
    expect(highLowCorrect('higher', 5, 1)).toBe(false);
    for (let seed = 0; seed < 20; seed += 1) {
      const card = highLowCard(seeded(seed + 1));
      expect(card).toBeGreaterThanOrEqual(1);
      expect(card).toBeLessThanOrEqual(13);
    }
  });
});
