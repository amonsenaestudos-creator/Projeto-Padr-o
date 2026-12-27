import { describe, expect, it } from 'vitest';
import { focusElapsedMinutes, remainingFromDeadline, summarizeFocus, type FocusSession } from './focus';

const session = (over: Partial<FocusSession>): FocusSession => ({
  id: 'f', minutes: 25, startedAt: '2026-03-10T10:00:00.000Z', finishedAt: '2026-03-10T10:25:00.000Z', playlistId: null, note: '', ...over,
});

describe('sessões de foco', () => {
  it('soma hoje e a semana', () => {
    const list = [session({}), session({ id: 'g', minutes: 50, finishedAt: '2026-03-09T10:00:00.000Z' }), session({ id: 'h', minutes: 25, finishedAt: '2026-02-01T10:00:00.000Z' })];
    const totals = summarizeFocus(list, '2026-03-10');
    expect(totals.today).toBe(25);
    expect(totals.week).toBe(75);
    expect(totals.sessions).toBe(3);
  });

  it('sem sessões, tudo zero', () => {
    expect(summarizeFocus([], '2026-03-10')).toEqual({ today: 0, week: 0, sessions: 0 });
  });
});

describe('timer de foco por prazo (timestamp)', () => {
  const start = 1_000_000;

  it('deriva os segundos restantes do relógio, não de decrementos', () => {
    expect(remainingFromDeadline(start + 25 * 60_000, start)).toBe(1500);
    expect(remainingFromDeadline(start + 25 * 60_000, start + 60_000)).toBe(1440);
    // Arredonda para cima enquanto falta menos de 1 s (não mostra 00:00 antes da hora).
    expect(remainingFromDeadline(start + 1500, start + 1200)).toBe(1);
    expect(remainingFromDeadline(start + 1000, start + 1000)).toBe(0);
  });

  it('nunca fica negativo mesmo depois do prazo (aba dormiu por horas)', () => {
    expect(remainingFromDeadline(start + 25 * 60_000, start + 10 * 3_600_000)).toBe(0);
  });

  it('trata prazo inválido como zerado', () => {
    expect(remainingFromDeadline(Number.NaN, start)).toBe(0);
    expect(remainingFromDeadline(start, Number.NaN)).toBe(0);
  });

  it('registra os minutos realmente decorridos, com mínimo de 1 e máximo do total', () => {
    expect(focusElapsedMinutes(25 * 60, 0)).toBe(25);
    expect(focusElapsedMinutes(25 * 60, 25 * 60)).toBe(1);
    expect(focusElapsedMinutes(25 * 60, 24 * 60)).toBe(1);
    expect(focusElapsedMinutes(25 * 60, 23 * 60)).toBe(2);
    expect(focusElapsedMinutes(15 * 60, 7 * 60 + 30)).toBe(8);
    // Restante maior que o total (dado inválido) não gera tempo negativo nem acima do total.
    expect(focusElapsedMinutes(25 * 60, 99 * 60)).toBe(1);
    expect(focusElapsedMinutes(25 * 60, -50)).toBe(25);
  });
});
