import { describe, expect, it } from 'vitest';
import type { WorkoutSessionSet } from '@/types';
import {
  buildExerciseLogDrafts,
  buildFinishNote,
  computeElapsedSeconds,
  formatElapsed,
  formatKg,
  nextSetIndex,
  parseIntegerInput,
  parseWeightInput,
  restRemainingSeconds,
  summarizeSets,
} from './workoutSession';

function set(partial: Partial<WorkoutSessionSet>): WorkoutSessionSet {
  return {
    id: Math.random().toString(36).slice(2),
    sessionId: 's1',
    exerciseId: 'e1',
    exerciseName: 'Supino',
    setIndex: 1,
    weight: 20,
    reps: 10,
    rir: null,
    isWarmup: false,
    note: '',
    completedAt: '2026-12-27T10:00:00.000Z',
    createdAt: '',
    updatedAt: '',
    ...partial,
  };
}

describe('Modo de Treino — cronômetro e descanso por timestamp', () => {
  it('calcula segundos decorridos desde started_at', () => {
    const start = '2026-12-27T10:00:00.000Z';
    expect(computeElapsedSeconds(start, Date.parse('2026-12-27T10:01:30.000Z'))).toBe(90);
    expect(computeElapsedSeconds(start, Date.parse('2026-12-27T09:59:00.000Z'))).toBe(0);
    expect(computeElapsedSeconds('data-ruim', Date.now())).toBe(0);
  });

  it('formata mm:ss e h:mm:ss', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(90)).toBe('01:30');
    expect(formatElapsed(3661)).toBe('1:01:01');
    expect(formatElapsed(-5)).toBe('00:00');
    expect(formatElapsed(Number.NaN)).toBe('00:00');
  });

  it('calcula o descanso restante a partir de rest_ends_at', () => {
    const now = Date.parse('2026-12-27T10:00:00.000Z');
    expect(restRemainingSeconds(null, now)).toBe(0);
    expect(restRemainingSeconds('2026-12-27T10:01:00.000Z', now)).toBe(60);
    expect(restRemainingSeconds('2026-12-27T10:00:00.400Z', now)).toBe(1);
    expect(restRemainingSeconds('2026-12-27T09:59:00.000Z', now)).toBe(0);
    expect(restRemainingSeconds('data-ruim', now)).toBe(0);
  });

  it('numera a próxima série por exercício', () => {
    const sets = [
      { exerciseId: 'e1', setIndex: 1 },
      { exerciseId: 'e1', setIndex: 2 },
      { exerciseId: 'e2', setIndex: 1 },
    ];
    expect(nextSetIndex(sets, 'e1')).toBe(3);
    expect(nextSetIndex(sets, 'e2')).toBe(2);
    expect(nextSetIndex(sets, 'e3')).toBe(1);
  });
});

describe('Modo de Treino — resumo e registros ao finalizar', () => {
  const sets = [
    set({ exerciseId: 'e1', exerciseName: 'Supino', setIndex: 1, weight: 10, reps: 10, isWarmup: true }),
    set({ exerciseId: 'e1', exerciseName: 'Supino', setIndex: 2, weight: 20, reps: 10, rir: 2 }),
    set({ exerciseId: 'e1', exerciseName: 'Supino', setIndex: 3, weight: 20, reps: 8, rir: 1 }),
    set({ exerciseId: 'e2', exerciseName: 'Agachamento', setIndex: 1, weight: null, reps: 12 }),
  ];

  it('soma volume só das séries de trabalho com carga', () => {
    const summary = summarizeSets(sets);
    expect(summary.totalSets).toBe(4);
    expect(summary.workingSets).toBe(3);
    expect(summary.warmupSets).toBe(1);
    expect(summary.exercises).toBe(2);
    expect(summary.volumeKg).toBe(20 * 10 + 20 * 8);
  });

  it('agrupa séries de trabalho por exercício para o progresso', () => {
    const drafts = buildExerciseLogDrafts(sets);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({
      exerciseId: 'e1', exerciseName: 'Supino', sets: 2, reps: '10, 8', weight: 20,
    });
    expect(drafts[1]).toMatchObject({
      exerciseId: 'e2', exerciseName: 'Agachamento', sets: 1, reps: '12', weight: null,
    });
  });

  it('mantém exercício que só teve aquecimento', () => {
    const drafts = buildExerciseLogDrafts([set({ exerciseName: 'Remada', weight: 8, reps: 15, isWarmup: true })]);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ exerciseName: 'Remada', sets: 1, reps: '15', weight: 8 });
  });

  it('descreve o resumo anexado às notas do treino', () => {
    const note = buildFinishNote(summarizeSets(sets));
    expect(note).toContain('Modo de Treino: 3 séries (+1 aquecimento)');
    expect(note).toContain('2 exercícios');
    expect(note).toContain('volume 360 kg');
    expect(buildFinishNote(summarizeSets([set({ isWarmup: true })]))).toContain('0 séries (+1 aquecimento)');
  });

  it('formata kg em pt-BR sem casas desnecessárias', () => {
    expect(formatKg(20)).toBe('20');
    expect(formatKg(12.5)).toBe('12,5');
  });
});

describe('Modo de Treino — leitura dos campos', () => {
  it('aceita carga vazia, vírgula ou ponto', () => {
    expect(parseWeightInput('')).toBeNull();
    expect(parseWeightInput('  ')).toBeNull();
    expect(parseWeightInput('12,5')).toBe(12.5);
    expect(parseWeightInput('20')).toBe(20);
    expect(parseWeightInput('0')).toBe(0);
    expect(parseWeightInput('1000')).toBe(1000);
  });

  it('recusa carga inválida com mensagem clara', () => {
    expect(() => parseWeightInput('-1')).toThrow(/Carga inválida/);
    expect(() => parseWeightInput('1001')).toThrow(/Carga inválida/);
    expect(() => parseWeightInput('abc')).toThrow(/Carga inválida/);
  });

  it('valida inteiros obrigatórios e opcionais', () => {
    expect(parseIntegerInput('10', 'Repetições', 1, 200)).toBe(10);
    expect(() => parseIntegerInput('', 'Repetições', 1, 200)).toThrow(/Informe Repetições/);
    expect(() => parseIntegerInput('0', 'Repetições', 1, 200)).toThrow(/Valor inválido/);
    expect(() => parseIntegerInput('7,5', 'Repetições', 1, 200)).toThrow(/Valor inválido/);
    expect(parseIntegerInput('', 'RIR', 0, 10, true)).toBeNull();
    expect(parseIntegerInput('2', 'RIR', 0, 10, true)).toBe(2);
    expect(() => parseIntegerInput('11', 'RIR', 0, 10, true)).toThrow(/Valor inválido/);
  });
});
