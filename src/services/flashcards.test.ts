import { describe, expect, it } from 'vitest';
import { describeInterval, scheduleReview, type SchedulerState } from './flashcards';

const fresh: SchedulerState = { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
const today = '2026-12-19';

describe('scheduleReview (SM-2 simplificado)', () => {
  it('primeiro acerto "bom" vence amanhã e mantém a facilidade', () => {
    const next = scheduleReview(fresh, 'good', today);
    expect(next.repetitions).toBe(1);
    expect(next.intervalDays).toBe(1);
    expect(next.dueDate).toBe('2026-12-20');
    expect(next.ease).toBe(2.5);
    expect(next.intervalLabel).toBe('amanhã');
  });

  it('segundo acerto usa 6 dias e o terceiro multiplica pela facilidade', () => {
    const second = scheduleReview({ ease: 2.5, intervalDays: 1, repetitions: 1, lapses: 0 }, 'good', today);
    expect(second.intervalDays).toBe(6);
    const third = scheduleReview({ ease: 2.5, intervalDays: 6, repetitions: 2, lapses: 0 }, 'good', today);
    expect(third.intervalDays).toBe(15);
    expect(third.dueDate).toBe('2027-01-03');
  });

  it('"difícil" reduz a facilidade e "fácil" aumenta', () => {
    expect(scheduleReview(fresh, 'hard', today).ease).toBeLessThan(2.5);
    expect(scheduleReview(fresh, 'easy', today).ease).toBeGreaterThan(2.5);
  });

  it('"fácil" aplica bônus de 1.3 no intervalo', () => {
    const easy = scheduleReview({ ease: 2.5, intervalDays: 1, repetitions: 1, lapses: 0 }, 'easy', today);
    expect(easy.intervalDays).toBe(8);
  });

  it('"de novo" zera repetições, conta lapse e deixa para hoje', () => {
    const again = scheduleReview({ ease: 2.5, intervalDays: 15, repetitions: 3, lapses: 1 }, 'again', today);
    expect(again.repetitions).toBe(0);
    expect(again.lapses).toBe(2);
    expect(again.intervalDays).toBe(0);
    expect(again.dueDate).toBe(today);
    expect(again.ease).toBe(2.3);
    expect(again.intervalLabel).toBe('hoje de novo');
  });

  it('respeita piso e teto de facilidade', () => {
    let state: SchedulerState = { ...fresh };
    for (let i = 0; i < 20; i += 1) state = { ...state, ...scheduleReview(state, 'again', today) };
    expect(state.ease).toBeGreaterThanOrEqual(1.3);
    let easyState: SchedulerState = { ...fresh };
    for (let i = 0; i < 20; i += 1) easyState = { ...easyState, ...scheduleReview(easyState, 'easy', today) };
    expect(easyState.ease).toBeLessThanOrEqual(3);
  });

  it('nunca agenda intervalo zero para um acerto', () => {
    for (const rating of ['hard', 'good', 'easy'] as const) {
      expect(scheduleReview(fresh, rating, today).intervalDays).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('describeInterval', () => {
  it('descreve dias e meses em português', () => {
    expect(describeInterval(1)).toBe('amanhã');
    expect(describeInterval(6)).toBe('em 6 dias');
    expect(describeInterval(30)).toBe('em 1 mês');
    expect(describeInterval(75)).toBe('em 3 meses');
  });
});
