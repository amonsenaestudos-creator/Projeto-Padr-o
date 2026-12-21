import { describe, expect, it } from 'vitest';
import { mascotGreeting, seasonForDate } from './season';

describe('mascote sazonal', () => {
  it('mapeia os meses para as estações do hemisfério sul', () => {
    expect(seasonForDate(new Date(2026, 0, 15)).id).toBe('summer');
    expect(seasonForDate(new Date(2026, 2, 1)).id).toBe('autumn');
    expect(seasonForDate(new Date(2026, 5, 21)).id).toBe('winter');
    expect(seasonForDate(new Date(2026, 8, 22)).id).toBe('spring');
    expect(seasonForDate(new Date(2026, 11, 31)).id).toBe('summer');
  });

  it('personaliza a saudação quando há nome', () => {
    const anon = mascotGreeting(new Date(2026, 6, 1));
    expect(anon.season.label).toBe('Inverno');
    expect(anon.message).toContain('calma');
    const named = mascotGreeting(new Date(2026, 3, 1), 'Ana');
    expect(named.message.startsWith('Ana, ')).toBe(true);
  });
});
