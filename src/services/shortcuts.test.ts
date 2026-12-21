import { describe, expect, it } from 'vitest';
import { GOTO_ROUTES, KONAMI_SEQUENCE, SHORTCUTS, isKonamiSequence, pushKeyBuffer, resolveGotoSequence, shortcutsByGroup } from './shortcuts';

describe('atalhos de teclado', () => {
  it('organiza os atalhos em grupos e inclui os essenciais', () => {
    const all = SHORTCUTS.flatMap((item) => item.keys.map((key) => key)).join(' ');
    expect(all).toMatch(/Ctrl/);
    expect(shortcutsByGroup('Global').some((item) => item.keys.includes('N'))).toBe(true);
    expect(shortcutsByGroup('Anotações').some((item) => item.keys.join('+') === 'Ctrl+S')).toBe(true);
    expect(SHORTCUTS.length).toBeGreaterThanOrEqual(10);
  });

  it('reconhece o código Konami só quando a sequência está completa no fim', () => {
    expect(isKonamiSequence([...KONAMI_SEQUENCE])).toBe(true);
    expect(isKonamiSequence(['x', ...KONAMI_SEQUENCE, 'y'].slice(0, 10))).toBe(false);
    expect(isKonamiSequence(['ArrowUp', 'ArrowUp', 'ArrowDown'])).toBe(false);
    expect(isKonamiSequence(KONAMI_SEQUENCE.map((k) => k.toUpperCase()))).toBe(true);
  });

  it('limita o buffer de teclas ao tamanho da sequência', () => {
    let buffer: string[] = [];
    for (let i = 0; i < 25; i += 1) buffer = pushKeyBuffer(buffer, `k${i}`);
    expect(buffer).toHaveLength(10);
    expect(buffer[9]).toBe('k24');
  });

  it('resolve “G + tecla” para rotas reais e ignora o resto', () => {
    expect(resolveGotoSequence(['g', 'h'])).toBe('/');
    expect(resolveGotoSequence(['x', 'G', 'T'])).toBe('/tarefas');
    expect(resolveGotoSequence(['g', 'm'])).toBe('/mapas');
    expect(resolveGotoSequence(['g', 'z'])).toBeNull();
    expect(resolveGotoSequence(['g'])).toBeNull();
    for (const route of Object.values(GOTO_ROUTES)) expect(route.startsWith('/')).toBe(true);
    const goGroup = shortcutsByGroup('Ir para');
    expect(goGroup.some((item) => item.keys.join('+') === 'G+H')).toBe(true);
    expect(shortcutsByGroup('Global').some((item) => item.keys.join('+') === 'Ctrl+Shift+A')).toBe(true);
  });
});
