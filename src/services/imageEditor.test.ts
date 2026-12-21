import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ADJUSTMENTS, FILTER_PRESETS, applyPreset, cropRect, defaultEditState, describeEditState, editedFileName, filterCss,
  isEditPristine, normalizeCrop, outputSize, rectFromPoints, simplifyStroke,
} from './imageEditor';

describe('editor de imagens — regras puras', () => {
  it('estado inicial é pristine e some quando qualquer parâmetro muda', () => {
    const base = defaultEditState();
    expect(isEditPristine(base)).toBe(true);
    expect(describeEditState(base)).toEqual([]);
    expect(isEditPristine({ ...base, rotation: 90 })).toBe(false);
    expect(isEditPristine({ ...base, adjustments: { ...DEFAULT_ADJUSTMENTS, blur: 2 } })).toBe(false);
    expect(isEditPristine({ ...base, flipH: true })).toBe(false);
    expect(isEditPristine({ ...base, texts: [{ id: 't', text: 'oi', x: 0, y: 0, size: 20, color: '#fff' }] })).toBe(false);
  });

  it('normaliza o recorte para nunca remover mais de 90% em cada eixo', () => {
    const c = normalizeCrop({ left: 0.8, right: 0.8, top: 0, bottom: 2 });
    expect(c.left + c.right).toBeCloseTo(0.9, 5);
    expect(c.top + c.bottom).toBeCloseTo(0.9, 5);
    expect(c.left).toBeCloseTo(c.right, 5);
    expect(c.left).toBeGreaterThanOrEqual(0);
    expect(normalizeCrop({ left: -1, right: 0, top: 0, bottom: 0 })).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
  });

  it('converte recorte em pixels inteiros dentro da origem', () => {
    expect(cropRect({ left: 0.1, right: 0.1, top: 0.25, bottom: 0 }, 1000, 800)).toEqual({ x: 100, y: 200, width: 800, height: 600 });
    const tiny = cropRect({ left: 0.999, right: 0, top: 0, bottom: 0 }, 10, 10);
    expect(tiny.width).toBeGreaterThanOrEqual(1);
    expect(tiny.x + tiny.width).toBeLessThanOrEqual(10);
  });

  it('calcula o tamanho de saída trocando largura e altura em 90° e 270°', () => {
    const crop = { left: 0.1, right: 0.1, top: 0, bottom: 0.5 };
    expect(outputSize(1000, 800, { crop, rotation: 0 })).toEqual({ width: 800, height: 400 });
    expect(outputSize(1000, 800, { crop, rotation: 90 })).toEqual({ width: 400, height: 800 });
    expect(outputSize(1000, 800, { crop, rotation: 180 })).toEqual({ width: 800, height: 400 });
    expect(outputSize(1000, 800, { crop, rotation: 270 })).toEqual({ width: 400, height: 800 });
  });

  it('monta o filtro CSS só com os ajustes diferentes do padrão', () => {
    expect(filterCss(DEFAULT_ADJUSTMENTS)).toBe('none');
    expect(filterCss({ ...DEFAULT_ADJUSTMENTS, brightness: 120, blur: 4 })).toBe('brightness(120%) blur(4px)');
    expect(filterCss({ ...DEFAULT_ADJUSTMENTS, grayscale: 100, hue: -30 })).toBe('hue-rotate(-30deg) grayscale(100%)');
    // Valores fora da faixa são limitados.
    expect(filterCss({ ...DEFAULT_ADJUSTMENTS, sepia: 999, contrast: -5 })).toBe('contrast(0%) sepia(100%)');
  });

  it('preset troca luz/cor mas preserva o desfoque escolhido', () => {
    const mono = FILTER_PRESETS.find((p) => p.id === 'mono');
    expect(mono).toBeTruthy();
    const next = applyPreset({ ...DEFAULT_ADJUSTMENTS, blur: 6, brightness: 150 }, mono!);
    expect(next.blur).toBe(6);
    expect(next.grayscale).toBe(100);
    expect(next.brightness).toBe(100);
  });

  it('descreve as edições em português para a confirmação de salvar', () => {
    const state = { ...defaultEditState(), rotation: 90 as const, flipH: true, crop: { left: 0.25, right: 0.25, top: 0, bottom: 0 }, adjustments: { ...DEFAULT_ADJUSTMENTS, saturation: 140 } };
    const text = describeEditState(state).join(' · ');
    expect(text).toContain('recorte (50% × 100%)');
    expect(text).toContain('rotação 90°');
    expect(text).toContain('espelhamento horizontal');
    expect(text).toContain('ajustes de luz/cor');
  });

  it('gera nome de cópia seguro sem sobrescrever a original', () => {
    expect(editedFileName('Foto da praia.JPG')).toBe('Foto da praia-editada.jpg');
    expect(editedFileName('sem-extensao')).toBe('sem-extensao-editada.png');
    expect(editedFileName('imagem.bmp', 'v2')).toBe('imagem-v2.png');
    expect(editedFileName('')).toBe('imagem-editada.png');
  });

  it('retângulo a partir do arrasto funciona em qualquer direção e é limitado a 0..1', () => {
    const r = rectFromPoints({ x: 0.8, y: 0.7 }, { x: 0.2, y: 0.1 });
    expect(r.x).toBe(0.2); expect(r.y).toBe(0.1);
    expect(r.w).toBeCloseTo(0.6, 6); expect(r.h).toBeCloseTo(0.6, 6);
    expect(rectFromPoints({ x: -1, y: 2 }, { x: 0.5, y: 0.5 })).toEqual({ x: 0, y: 0.5, w: 0.5, h: 0.5 });
  });

  it('simplifica traços removendo pontos repetidos e limitando coordenadas', () => {
    const points = simplifyStroke([{ x: 0.1, y: 0.1 }, { x: 0.1005, y: 0.1005 }, { x: 0.5, y: 0.5 }, { x: 2, y: -1 }]);
    expect(points).toEqual([{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0 }]);
  });
});
