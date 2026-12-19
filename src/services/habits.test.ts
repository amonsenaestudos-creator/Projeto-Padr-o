import { describe, expect, it } from 'vitest';
import { consistency, currentStreak, isScheduledOn } from './habits';
import type { HabitWithLogs } from '@/types';

function habit(overrides: Partial<HabitWithLogs> = {}): HabitWithLogs {
  return {
    id: 'h1',
    name: 'Alongar',
    category: 'personal',
    time: null,
    weekdays: null,
    frequency: 'daily',
    targetCount: 1,
    reminderEnabled: false,
    active: true,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    logs: [],
    ...overrides,
  } as HabitWithLogs;
}

const log = (date: string) => ({
  id: `l-${date}`, habitId: 'h1', date, completed: true, notes: '', createdAt: '', updatedAt: '',
});

// 19/12/2026 é um sábado.
const today = new Date(2026, 11, 19, 9, 0, 0);

describe('hábitos · agenda', () => {
  it('respeita os dias da semana escolhidos', () => {
    const h = habit({ frequency: 'weekly', weekdays: [1, 3, 5] });
    expect(isScheduledOn(h, '2026-12-21')).toBe(true); // segunda
    expect(isScheduledOn(h, '2026-12-22')).toBe(false); // terça
  });
});

describe('hábitos · consistência', () => {
  it('não derruba o número só porque hoje ainda não foi marcado', () => {
    // 7 dias (13 a 19/12) com o dia 18 marcado.
    const open = habit({ createdAt: '2026-12-01T10:00:00.000Z', logs: [log('2026-12-18')] });
    const done = habit({ createdAt: '2026-12-01T10:00:00.000Z', logs: [log('2026-12-18'), log('2026-12-19')] });
    // Hoje em aberto sai do denominador: 1 acerto em 6 dias previstos (17%).
    // Antes da correção daria 1/7 = 14% e mudaria sozinho à meia-noite.
    expect(consistency(open, 7, today)).toBe(17);
    expect(consistency(done, 7, today)).toBe(29);
    expect(consistency(open, 7, today)!).toBeGreaterThan(14);
  });

  it('conta apenas os dias desde a criação do hábito', () => {
    const h = habit({ createdAt: '2026-12-16T10:00:00.000Z' });
    // 16, 17, 18 marcados e 19 em aberto → 3 de 3 dias previstos = 100%
    h.logs = [log('2026-12-16'), log('2026-12-17'), log('2026-12-18')];
    expect(consistency(h, 30, today)).toBe(100);
  });

  it('retorna null quando não há dia previsto para avaliar', () => {
    const h = habit({ frequency: 'weekly', weekdays: [1], createdAt: '2026-12-19T10:00:00.000Z' });
    expect(consistency(h, 3, today)).toBeNull();
  });
});

describe('hábitos · sequência', () => {
  it('conta os dias seguidos e ignora o hoje em aberto', () => {
    const h = habit({ createdAt: '2026-12-01T10:00:00.000Z' });
    h.logs = [log('2026-12-18'), log('2026-12-17'), log('2026-12-16')];
    expect(currentStreak(h, today)).toBe(3);
  });

  it('zera a sequência quando o último dia previsto passou em branco', () => {
    const h = habit({ createdAt: '2026-12-01T10:00:00.000Z' });
    h.logs = [log('2026-12-16')];
    expect(currentStreak(h, today)).toBe(0);
  });

  it('não conta sequência anterior à criação', () => {
    const h = habit({ createdAt: '2026-12-18T10:00:00.000Z' });
    h.logs = [log('2026-12-18')];
    expect(currentStreak(h, today)).toBe(1);
  });
});
