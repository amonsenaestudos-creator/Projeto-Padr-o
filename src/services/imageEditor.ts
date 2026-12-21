/**
 * Editor de imagens — modelo e funções puras (sem canvas/React).
 *
 * A edição é não destrutiva: o arquivo original nunca é alterado até o
 * salvamento. O estado guarda só parâmetros; a imagem final é processada no
 * momento de salvar (ou de gerar a pré-visualização).
 */

export interface ImageAdjustments {
  brightness: number; // 100 = original
  contrast: number;
  saturation: number;
  hue: number; // graus, -180..180
  blur: number; // px, 0..20
  grayscale: number; // 0..100
  sepia: number; // 0..100
}

export interface ImageCrop {
  left: number; // 0..0.9 (fração removida de cada lado)
  right: number;
  top: number;
  bottom: number;
}

export type ImageRotation = 0 | 90 | 180 | 270;

export interface ImagePoint { x: number; y: number } // normalizado 0..1 na imagem final

export interface ImageStroke {
  id: string;
  color: string;
  width: number; // px na imagem final
  points: ImagePoint[];
}

export type ImageShapeKind = 'rect' | 'ellipse' | 'arrow';

export interface ImageShape {
  id: string;
  kind: ImageShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  width: number;
}

export interface ImageText {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
}

export interface ImageMosaic {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  block: number; // px
}

export interface ImageEditState {
  crop: ImageCrop;
  rotation: ImageRotation;
  flipH: boolean;
  flipV: boolean;
  adjustments: ImageAdjustments;
  strokes: ImageStroke[];
  shapes: ImageShape[];
  texts: ImageText[];
  mosaics: ImageMosaic[];
}

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 100, contrast: 100, saturation: 100, hue: 0, blur: 0, grayscale: 0, sepia: 0,
};

export const DEFAULT_CROP: ImageCrop = { left: 0, right: 0, top: 0, bottom: 0 };

export const MIN_CROP_KEEP = 0.1;

export function defaultEditState(): ImageEditState {
  return {
    crop: { ...DEFAULT_CROP },
    rotation: 0,
    flipH: false,
    flipV: false,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    strokes: [],
    shapes: [],
    texts: [],
    mosaics: [],
  };
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Normaliza a área de recorte para que nunca sobreponha lados nem suma a imagem. */
export function normalizeCrop(crop: ImageCrop): ImageCrop {
  let left = clamp(crop.left, 0, 1);
  let right = clamp(crop.right, 0, 1);
  let top = clamp(crop.top, 0, 1);
  let bottom = clamp(crop.bottom, 0, 1);
  // Mantém pelo menos MIN_CROP_KEEP da dimensão em cada eixo.
  if (left + right > 1 - MIN_CROP_KEEP) {
    const scale = (1 - MIN_CROP_KEEP) / (left + right);
    left *= scale;
    right *= scale;
  }
  if (top + bottom > 1 - MIN_CROP_KEEP) {
    const scale = (1 - MIN_CROP_KEEP) / (top + bottom);
    top *= scale;
    bottom *= scale;
  }
  return { left, right, top, bottom };
}

export interface PixelRect { x: number; y: number; width: number; height: number }

/** Converte o recorte normalizado em retângulo de pixels (inteiros, dentro da origem). */
export function cropRect(crop: ImageCrop, width: number, height: number): PixelRect {
  const c = normalizeCrop(crop);
  const x = Math.round(c.left * width);
  const y = Math.round(c.top * height);
  const w = Math.max(1, Math.round((1 - c.left - c.right) * width));
  const h = Math.max(1, Math.round((1 - c.top - c.bottom) * height));
  return { x: Math.min(x, Math.max(0, width - 1)), y: Math.min(y, Math.max(0, height - 1)), width: Math.min(w, width - x), height: Math.min(h, height - y) };
}

/** Tamanho da imagem depois do recorte e da rotação (90/270 trocam largura e altura). */
export function outputSize(sourceWidth: number, sourceHeight: number, state: Pick<ImageEditState, 'crop' | 'rotation'>): { width: number; height: number } {
  const rect = cropRect(state.crop, sourceWidth, sourceHeight);
  const swap = state.rotation === 90 || state.rotation === 270;
  return swap ? { width: rect.height, height: rect.width } : { width: rect.width, height: rect.height };
}

/** Filtro CSS equivalente aos ajustes (usado no canvas e nos testes). */
export function filterCss(adj: ImageAdjustments): string {
  const parts: string[] = [];
  if (adj.brightness !== 100) parts.push(`brightness(${clamp(adj.brightness, 0, 200)}%)`);
  if (adj.contrast !== 100) parts.push(`contrast(${clamp(adj.contrast, 0, 200)}%)`);
  if (adj.saturation !== 100) parts.push(`saturate(${clamp(adj.saturation, 0, 200)}%)`);
  if (adj.hue !== 0) parts.push(`hue-rotate(${clamp(adj.hue, -180, 180)}deg)`);
  if (adj.blur > 0) parts.push(`blur(${clamp(adj.blur, 0, 20)}px)`);
  if (adj.grayscale > 0) parts.push(`grayscale(${clamp(adj.grayscale, 0, 100)}%)`);
  if (adj.sepia > 0) parts.push(`sepia(${clamp(adj.sepia, 0, 100)}%)`);
  return parts.length ? parts.join(' ') : 'none';
}

export interface FilterPreset { id: string; label: string; adjustments: Partial<ImageAdjustments> }

export const FILTER_PRESETS: FilterPreset[] = [
  { id: 'none', label: 'Original', adjustments: {} },
  { id: 'vivid', label: 'Vívido', adjustments: { saturation: 135, contrast: 110, brightness: 102 } },
  { id: 'mono', label: 'Preto e branco', adjustments: { grayscale: 100, contrast: 112 } },
  { id: 'sepia', label: 'Sépia', adjustments: { sepia: 70, saturation: 90, brightness: 104 } },
  { id: 'soft', label: 'Suave', adjustments: { brightness: 108, contrast: 92, saturation: 95 } },
  { id: 'cool', label: 'Frio', adjustments: { hue: -18, saturation: 110, brightness: 102 } },
  { id: 'warm', label: 'Quente', adjustments: { hue: 14, saturation: 112, brightness: 104 } },
];

/** Aplica um preset mantendo os ajustes fora do preset (ex.: desfoque) e substitui os demais. */
export function applyPreset(adj: ImageAdjustments, preset: FilterPreset): ImageAdjustments {
  return { ...DEFAULT_ADJUSTMENTS, blur: adj.blur, ...preset.adjustments };
}

export function isEditPristine(state: ImageEditState): boolean {
  const a = state.adjustments;
  return state.rotation === 0 && !state.flipH && !state.flipV
    && state.crop.left === 0 && state.crop.right === 0 && state.crop.top === 0 && state.crop.bottom === 0
    && a.brightness === 100 && a.contrast === 100 && a.saturation === 100 && a.hue === 0 && a.blur === 0 && a.grayscale === 0 && a.sepia === 0
    && state.strokes.length === 0 && state.shapes.length === 0 && state.texts.length === 0 && state.mosaics.length === 0;
}

/** Resumo em PT-BR do que foi editado, para a confirmação de salvar. */
export function describeEditState(state: ImageEditState): string[] {
  const items: string[] = [];
  const c = state.crop;
  if (c.left || c.right || c.top || c.bottom) items.push(`recorte (${Math.round((1 - c.left - c.right) * 100)}% × ${Math.round((1 - c.top - c.bottom) * 100)}%)`);
  if (state.rotation) items.push(`rotação ${state.rotation}°`);
  if (state.flipH || state.flipV) items.push(`espelhamento${state.flipH && state.flipV ? ' horizontal e vertical' : state.flipH ? ' horizontal' : ' vertical'}`);
  if (filterCss(state.adjustments) !== 'none') items.push('ajustes de luz/cor ou filtros');
  if (state.strokes.length) items.push(`${state.strokes.length} traço(s)`);
  if (state.shapes.length) items.push(`${state.shapes.length} forma(s)`);
  if (state.texts.length) items.push(`${state.texts.length} texto(s)`);
  if (state.mosaics.length) items.push(`${state.mosaics.length} área(s) em mosaico`);
  return items;
}

/** Nome de arquivo para a cópia editada, sem sobrescrever a extensão original. */
export function editedFileName(originalName: string, suffix = 'editada'): string {
  const base = (originalName || 'imagem').replace(/\.[^.]+$/, '');
  const ext = originalName.includes('.') ? originalName.slice(originalName.lastIndexOf('.')) : '.png';
  const safeExt = /^\.(png|jpe?g|webp)$/i.test(ext) ? ext.toLowerCase().replace('jpeg', 'jpg') : '.png';
  return `${base}-${suffix}${safeExt}`;
}

/** Retângulo normalizado a partir de dois pontos de arrasto (ordem livre). */
export function rectFromPoints(a: ImagePoint, b: ImagePoint): { x: number; y: number; w: number; h: number } {
  const x = Math.min(clamp01(a.x), clamp01(b.x));
  const y = Math.min(clamp01(a.y), clamp01(b.y));
  const w = Math.abs(clamp01(a.x) - clamp01(b.x));
  const h = Math.abs(clamp01(a.y) - clamp01(b.y));
  return { x, y, w, h };
}

/** Evita traços com um único ponto (clique sem arrastar). */
export function simplifyStroke(points: ImagePoint[]): ImagePoint[] {
  const out: ImagePoint[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.abs(last.x - p.x) > 0.002 || Math.abs(last.y - p.y) > 0.002) out.push({ x: clamp01(p.x), y: clamp01(p.y) });
  }
  return out;
}
