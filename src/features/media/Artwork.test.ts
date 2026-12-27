import { describe, expect, it } from 'vitest';
import { artGradient, artInitials, artSeed } from './Artwork';

describe('capa gerada', () => {
  it('é estável para o mesmo nome', () => {
    expect(artSeed('Foco de manhã')).toBe(artSeed('Foco de manhã'));
    expect(artGradient('Foco de manhã')).toBe(artGradient('Foco de manhã'));
  });

  it('muda de cor entre nomes diferentes', () => {
    const seeds = ['Foco', 'Treino', 'Dormir', 'Caminho', 'Estudo', 'Livre', 'Manhã', 'Noite'];
    expect(new Set(seeds.map(artSeed)).size).toBeGreaterThan(3);
  });

  it('sempre devolve um gradiente válido', () => {
    for (const name of ['', 'a', 'Foco', 'Playlist muito longa com várias palavras']) {
      expect(artGradient(name)).toMatch(/^linear-gradient\(\d+deg, #[0-9a-f]{6}, #[0-9a-f]{6}\)$/i);
    }
  });

  it('usa as iniciais das duas primeiras palavras', () => {
    expect(artInitials('Foco de manhã')).toBe('FD');
    expect(artInitials('Treino')).toBe('TR');
    expect(artInitials('  ')).toBe('♪');
  });
});
