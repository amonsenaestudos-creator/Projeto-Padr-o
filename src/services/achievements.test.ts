import { describe, expect, it } from 'vitest';
import { evaluateAchievements, type AchievementStats } from './achievements';

const ZERO: AchievementStats = {
  tasks: 0, completedTasks: 0, notes: 0, inboxItems: 0, habitDays: 0, libraryItems: 0, focusSessions: 0, musicTracks: 0,
};

describe('conquistas', () => {
  it('começa tudo trancado, com progresso zero', () => {
    const list = evaluateAchievements(ZERO);
    expect(list.every((item) => !item.unlocked)).toBe(true);
    expect(list.every((item) => item.current === 0)).toBe(true);
  });

  it('desbloqueia pelo progresso real e limita a barra', () => {
    const list = evaluateAchievements({ ...ZERO, tasks: 60, completedTasks: 50 });
    const fifty = list.find((item) => item.id === 'fifty-done')!;
    expect(fifty.unlocked).toBe(true);
    expect(fifty.current).toBe(50);
    expect(list.find((item) => item.id === 'first-capture')?.unlocked).toBe(true);
  });

  it('segredo só aparece marcado como secreto', () => {
    const secret = evaluateAchievements(ZERO).find((item) => item.id === 'night-owl')!;
    expect(secret.secret).toBe(true);
    expect(secret.hint).toBe('???');
  });
});
