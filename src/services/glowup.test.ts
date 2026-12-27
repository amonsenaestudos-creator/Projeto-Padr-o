import { describe, expect, it } from 'vitest';
import { CUT_INTERVAL_DAYS, averagePrice, daysBetween, mostFrequentCut, suggestNextCutDate, type GlowCut } from './glowup';
import { fitWithin } from './photoStore';
import { lastPerformance, personalBest, progressionHint, repCeiling, suggestProgression } from './exerciseLogs';
import type { ExerciseLog } from './exerciseLogs';

function cut(partial: Partial<GlowCut>): GlowCut {
  return {
    id: Math.random().toString(36).slice(2),
    date: '2026-01-10',
    cutId: 'social',
    title: '',
    barber: '',
    price: null,
    rating: null,
    notes: '',
    photoId: null,
    thumb: '',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
    ...partial,
  };
}

function log(partial: Partial<ExerciseLog>): ExerciseLog {
  return {
    id: Math.random().toString(36).slice(2),
    workoutId: 'w1',
    exerciseId: 'e1',
    exerciseName: 'Supino',
    date: '2026-01-10',
    sets: 3,
    reps: '10',
    weight: 10,
    notes: '',
    createdAt: '',
    updatedAt: '',
    ...partial,
  };
}

describe('glow up · cortes', () => {
  it('conta dias entre datas', () => {
    expect(daysBetween('2026-01-10', '2026-02-09')).toBe(30);
    expect(daysBetween('2026-01-10', '2026-01-10')).toBe(0);
    expect(daysBetween('data-ruim', '2026-01-10')).toBe(0);
  });

  it('sugere o próximo corte conforme a manutenção do visual', () => {
    expect(suggestNextCutDate('2026-01-01', 'alta')).toBe('2026-01-22');
    expect(suggestNextCutDate('2026-01-01', 'media')).toBe('2026-01-29');
    expect(suggestNextCutDate('2026-01-01', 'baixa')).toBe('2026-02-05');
    expect(suggestNextCutDate(null, 'media')).toBeNull();
    expect(CUT_INTERVAL_DAYS.alta).toBeLessThan(CUT_INTERVAL_DAYS.baixa);
  });

  it('descobre o corte mais repetido e a média de preço', () => {
    const cuts = [cut({ cutId: 'americano', price: 40 }), cut({ cutId: 'social', price: 30 }), cut({ cutId: 'americano' })];
    expect(mostFrequentCut(cuts)).toBe('americano');
    expect(averagePrice(cuts)).toBe(35);
    expect(averagePrice([cut({ price: null })])).toBeNull();
    expect(mostFrequentCut([cut({ cutId: '' })])).toBeNull();
  });

  it('reduz a imagem mantendo proporção', () => {
    expect(fitWithin(2000, 1000, 1000)).toEqual({ width: 1000, height: 500 });
    expect(fitWithin(200, 300, 1000)).toEqual({ width: 200, height: 300 });
    expect(fitWithin(0, 0, 1000)).toEqual({ width: 0, height: 0 });
  });
});

describe('treino · progressão', () => {
  it('lê o topo da faixa de repetições', () => {
    expect(repCeiling('10-12')).toBe(12);
    expect(repCeiling('30-45s')).toBe(45);
    expect(repCeiling('8')).toBe(8);
    expect(repCeiling('até falhar')).toBeNull();
  });

  it('encontra o último registro e o recorde', () => {
    const logs = [
      log({ date: '2026-01-05', weight: 10, reps: '12' }),
      log({ date: '2026-01-12', weight: 12, reps: '8' }),
      log({ exerciseName: 'Remada', date: '2026-01-14', weight: 20 }),
    ];
    expect(lastPerformance(logs, 'supino')?.date).toBe('2026-01-12');
    expect(lastPerformance(logs, 'Supino')?.weight).toBe(12);
    expect(personalBest(logs, 'supino')).toBe(12);
    expect(personalBest(logs, 'inexistente')).toBeNull();
  });

  it('sugere subir a carga só quando o topo da faixa foi atingido', () => {
    expect(progressionHint({ reps: '10-12' }, log({ reps: '12', weight: 12 })))
      .toContain('13 kg');
    expect(progressionHint({ reps: '10-12' }, log({ reps: '9', weight: 12 })))
      .toContain('chegar a 12');
    expect(progressionHint({ reps: '10-12' }, log({ reps: '12', weight: 22 }))).toContain('24,5 kg');
    expect(progressionHint({ reps: '10' }, null)).toContain('Sem registro');
  });

  it('devolve a progressão sugerida em dados estruturados para confirmar antes de aplicar', () => {
    const subir = suggestProgression({ reps: '10-12' }, log({ reps: '12', weight: 12 }));
    expect(subir).toMatchObject({ kind: 'increase', suggestedWeight: 13 });
    const subirPesado = suggestProgression({ reps: '8' }, log({ reps: '8', weight: 22 }));
    expect(subirPesado).toMatchObject({ kind: 'increase', suggestedWeight: 24.5 });
    const manter = suggestProgression({ reps: '10-12' }, log({ reps: '9', weight: 12 }));
    expect(manter).toMatchObject({ kind: 'maintain', suggestedWeight: 12, suggestedReps: '12' });
    expect(manter.suggestedWeight).toBe(12);
    const semRegistro = suggestProgression({ reps: '10-12' }, null);
    expect(semRegistro).toMatchObject({ kind: 'record', suggestedWeight: null, suggestedReps: '10-12' });
  });
});
