import { describe, expect, it } from 'vitest';
import { HOME_PRESETS, HOME_STYLES, parseHomeStyle, presetLayout } from './homeStyle';

describe('homeStyle', () => {
  it('cai no painel quando o valor é desconhecido ou vazio', () => {
    expect(parseHomeStyle(undefined)).toBe('panel');
    expect(parseHomeStyle('outro')).toBe('panel');
    expect(parseHomeStyle('agenda')).toBe('agenda');
    expect(parseHomeStyle('minimal')).toBe('minimal');
  });

  it('cada preset cobre todos os widgets exatamente uma vez', () => {
    for (const option of HOME_STYLES) {
      const layout = presetLayout(option.id);
      expect(new Set(layout.order).size).toBe(layout.order.length);
      expect(layout.order).toHaveLength(10);
    }
  });

  it('agenda coloca a linha do tempo antes da atenção', () => {
    const layout = presetLayout('agenda');
    expect(layout.order.indexOf('timeline')).toBeLessThan(layout.order.indexOf('attention'));
  });

  it('minimal esconde plano e equilíbrio, mas mantém os demais', () => {
    const layout = presetLayout('minimal');
    expect(layout.hidden).toEqual(['plan', 'balance']);
    expect(layout.order).toContain('attention');
    expect(layout.order).toContain('deadlines');
  });

  it('o painel mantém o padrão com atenção primeiro', () => {
    expect(HOME_PRESETS.panel.order[0]).toBe('attention');
    expect(presetLayout('panel').hidden).toEqual([]);
  });
});
