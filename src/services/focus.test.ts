import { describe, expect, it } from 'vitest';
import { summarizeFocus, type FocusSession } from './focus';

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
