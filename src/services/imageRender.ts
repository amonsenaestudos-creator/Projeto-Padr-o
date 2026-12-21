/**
 * Renderização da imagem editada em canvas. O arquivo original nunca é tocado:
 * o resultado só existe em memória até o salvamento.
 */
import {
  cropRect, filterCss, normalizeCrop, outputSize, simplifyStroke, type ImageEditState, type ImagePoint,
} from './imageEditor';

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não oferece canvas para editar a imagem.');
  return ctx;
}

/** Carrega um Blob de imagem em um HTMLImageElement (URL temporária revogada ao final). */
export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível abrir esta imagem. O formato pode não ser suportado.')); };
    image.src = url;
  });
}

/** Desenha uma seta com ponta proporcional ao comprimento. */
function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const length = Math.hypot(x2 - x1, y2 - y1);
  const head = Math.min(26, Math.max(10, length * 0.18));
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 7), y2 - head * Math.sin(angle - Math.PI / 7));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 7), y2 - head * Math.sin(angle + Math.PI / 7));
  ctx.closePath();
  ctx.fill();
}

function mosaicRegion(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number, block: number): void {
  const bx = Math.round(x * canvas.width);
  const by = Math.round(y * canvas.height);
  const bw = Math.max(1, Math.round(w * canvas.width));
  const bh = Math.max(1, Math.round(h * canvas.height));
  if (bw < 2 || bh < 2) return;
  const cols = Math.max(1, Math.round(bw / Math.max(4, block)));
  const rows = Math.max(1, Math.round(bh / Math.max(4, block)));
  const small = makeCanvas(cols, rows);
  const sctx = context2d(small);
  sctx.drawImage(canvas, bx, by, bw, bh, 0, 0, cols, rows);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, cols, rows, bx, by, bw, bh);
  ctx.restore();
}

/**
 * Processa a imagem de origem com o estado de edição e devolve um canvas novo.
 * Ordem: recorte → rotação/espelho → luz/cor/filtros → mosaico → formas → traços → textos.
 */
export function renderEditedImage(source: CanvasImageSource, sourceWidth: number, sourceHeight: number, state: ImageEditState, maxDimension = 4096): HTMLCanvasElement {
  if (!(sourceWidth > 0) || !(sourceHeight > 0)) throw new Error('A imagem não tem dimensões válidas.');
  const crop = normalizeCrop(state.crop);
  const rect = cropRect(crop, sourceWidth, sourceHeight);

  // 1) Recorte na orientação original.
  const cropped = makeCanvas(rect.width, rect.height);
  context2d(cropped).drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);

  // 2) Saída: rotação/espelho + ajustes de luz/cor/filtros, com limite opcional de dimensão.
  const full = outputSize(sourceWidth, sourceHeight, { crop, rotation: state.rotation });
  const scale = Math.min(1, Math.max(1, maxDimension) / Math.max(full.width, full.height));
  const out = makeCanvas(full.width * scale, full.height * scale);
  const ctx = context2d(out);
  const drawW = cropped.width * scale;
  const drawH = cropped.height * scale;
  ctx.save();
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((state.rotation * Math.PI) / 180);
  ctx.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  ctx.filter = filterCss(state.adjustments);
  ctx.drawImage(cropped, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
  ctx.filter = 'none';

  const W = out.width;
  const H = out.height;

  // 3) Mosaico sobre a imagem já filtrada.
  for (const region of state.mosaics) mosaicRegion(ctx, out, region.x, region.y, region.w, region.h, Math.max(4, region.block * scale));

  // 5) Formas.
  for (const shape of state.shapes) {
    const x = shape.x * W;
    const y = shape.y * H;
    const w = shape.w * W;
    const h = shape.h * H;
    ctx.save();
    ctx.strokeStyle = shape.color;
    ctx.fillStyle = shape.color;
    ctx.lineWidth = shape.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (shape.kind === 'rect') {
      ctx.strokeRect(x, y, w, h);
    } else if (shape.kind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawArrow(ctx, x, y, x + w, y + h);
    }
    ctx.restore();
  }

  // 6) Traços à mão livre.
  for (const stroke of state.strokes) {
    const points = simplifyStroke(stroke.points);
    if (points.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((point, index) => {
      const px = point.x * W;
      const py = point.y * H;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  // 7) Textos com contorno para continuarem legíveis em fundos claros ou escuros.
  for (const text of state.texts) {
    ctx.save();
    ctx.font = `700 ${Math.max(12, text.size)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, text.size / 8);
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.fillStyle = text.color;
    const x = text.x * W;
    const y = text.y * H;
    const lines = text.text.split('\n').slice(0, 8);
    lines.forEach((line, index) => {
      const ly = y + index * text.size * 1.2;
      ctx.strokeText(line, x, ly);
      ctx.fillText(line, x, ly);
    });
    ctx.restore();
  }

  return out;
}

/** Converte o canvas em Blob (PNG por padrão; JPEG/WebP conforme o tipo original). */
export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar a imagem editada.'));
    }, type, quality);
  });
}

/** Converte um ponto do ponteiro em coordenada normalizada (0..1) dentro do canvas exibido. */
export function pointerToNormalized(canvas: HTMLCanvasElement, clientX: number, clientY: number): ImagePoint {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
  return { x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)), y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)) };
}
