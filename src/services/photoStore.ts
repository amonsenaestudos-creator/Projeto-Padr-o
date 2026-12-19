import { createId, nowIso } from '@/utils/date';
import { idbDelete, idbGet, idbKeys, idbSet, estimateStorage } from '@/database/webStore';

/**
 * Fotos do usuário (cortes de cabelo, por enquanto).
 *
 * A imagem original redimensionada fica como Blob no IndexedDB; no SQLite
 * guardamos apenas uma miniatura pequena (data URL) para listas e um `photo_id`
 * para abrir a foto em tamanho maior. Nada sai do aparelho.
 */

export interface PhotoMeta {
  id: string;
  thumb: string;
  width: number;
  height: number;
  bytes: number;
}

const PHOTO_PREFIX = 'photo:';
const MAX_FULL_SIDE = 1280;
const MAX_THUMB_SIDE = 260;
const FULL_QUALITY = 0.82;
const THUMB_QUALITY = 0.68;

/** Calcula o tamanho reduzido mantendo a proporção (puro, testável). */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function loadBitmap(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; revoke: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, revoke: () => bitmap.close?.() };
    } catch { /* cai no fallback */ }
  }
  const url = URL.createObjectURL(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    img.src = url;
  });
  return { source: image, width: image.naturalWidth, height: image.naturalHeight, revoke: () => URL.revokeObjectURL(url) };
}

function drawToCanvas(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não conseguiu processar a imagem.');
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Falha ao converter a imagem.'))), 'image/jpeg', quality);
  });
}

/**
 * Redimensiona, comprime e grava a foto. Retorna a miniatura para o SQLite.
 * Lança erro com mensagem amigável quando o navegador não suporta canvas.
 */
export async function savePhoto(file: Blob): Promise<PhotoMeta> {
  if (!file || file.size === 0) throw new Error('A imagem está vazia.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Imagem muito grande (máximo 25 MB).');

  const bitmap = await loadBitmap(file);
  try {
    const full = fitWithin(bitmap.width, bitmap.height, MAX_FULL_SIDE);
    const thumb = fitWithin(bitmap.width, bitmap.height, MAX_THUMB_SIDE);
    const fullBlob = await canvasToBlob(drawToCanvas(bitmap.source, full.width, full.height), FULL_QUALITY);
    const thumbBlob = await canvasToBlob(drawToCanvas(bitmap.source, thumb.width, thumb.height), THUMB_QUALITY);
    const id = createId();
    const saved = await idbSet(`${PHOTO_PREFIX}${id}`, fullBlob);
    if (!saved) throw new Error('Não foi possível guardar a foto neste navegador.');
    const thumbDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Falha ao gerar a miniatura.'));
      reader.readAsDataURL(thumbBlob);
    });
    return { id, thumb: thumbDataUrl, width: full.width, height: full.height, bytes: fullBlob.size };
  } finally {
    bitmap.revoke();
  }
}

const urlCache = new Map<string, string>();

/** URL temporária da foto completa (cache em memória). */
export async function getPhotoUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id);
  if (cached) return cached;
  const blob = await idbGet<Blob>(`${PHOTO_PREFIX}${id}`);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export async function deletePhoto(id: string): Promise<void> {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
  await idbDelete(`${PHOTO_PREFIX}${id}`);
}

/** Quantas fotos estão guardadas e quanto ocupam (para o aviso de backup). */
export async function photoStats(): Promise<{ count: number; estimatePct: number | null; usage: number }> {
  const keys = await idbKeys(PHOTO_PREFIX);
  const estimate = await estimateStorage();
  return { count: keys.length, estimatePct: estimate.pct, usage: estimate.usage };
}

/** Lê arquivo escolhido no <input type="file"> ou vindo de outra fonte. */
export function fileFromInput(event: Event): File | null {
  const input = event.target as HTMLInputElement | null;
  return input?.files?.[0] ?? null;
}

export const PHOTO_STORAGE_HINT = 'As fotos ficam só neste aparelho (IndexedDB) e não entram no backup em JSON.';
void nowIso;
