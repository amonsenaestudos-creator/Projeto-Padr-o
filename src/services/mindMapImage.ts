/**
 * O mapa mental em PNG (canvas do navegador).
 *
 * A regra pura está em `mindMap.ts`; aqui só há desenho e download. Sem canvas
 * ou sem mapa, lança em português em vez de baixar uma imagem em branco.
 */
import { downloadBlob } from './fileStore';
import { MIND_MAP_REF_LABEL, mapLimits, mindMapFileName, nodeById, summaryOfMindMap, NODE_SIZE, type MindMap, type MindMapNode } from './mindMap';

const FONT = 'Inter, ui-sans-serif, system-ui, sans-serif';
const BACKGROUND = '#0f1115';
const CARD = '#1a1e26';
const TEXT = '#f3f5f8';
const MUTED = '#9aa4b2';
const MARGIN = 56;
const HEADER = 116;
const TARGET_WIDTH = 1800;

function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size = 14, color = TEXT, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines = 3): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const attempt = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(attempt).width > width) {
      lines.push(line);
      line = '';
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1] ?? '';
        lines[maxLines - 1] = `${last.replace(/[,.;:]$/, '')}…`;
        return lines;
      }
    }
    line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function drawNode(ctx: CanvasRenderingContext2D, node: MindMapNode, origin: { x: number; y: number }, scale: number) {
  const width = NODE_SIZE.width * scale;
  const height = NODE_SIZE.height * scale;
  const x = origin.x + node.x * scale - width / 2;
  const y = origin.y + node.y * scale - height / 2;
  roundRect(ctx, x, y, width, height, Math.min(14, height / 3));
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, width, height, Math.min(14, height / 3));
  ctx.clip();
  ctx.fillStyle = node.color;
  ctx.fillRect(x, y, 4, height);
  ctx.restore();
  roundRect(ctx, x, y, width, height, Math.min(14, height / 3));
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = `${node.color}99`;
  ctx.stroke();

  const size = Math.round(13 * Math.max(0.85, Math.min(1.2, scale)));
  ctx.font = `550 ${size}px ${FONT}`;
  const lines = wrap(ctx, node.text, width - 30);
  const lineHeight = Math.round(size * 1.3);
  const start = y + height / 2 - ((lines.length - 1) * lineHeight) / 2 + size * 0.35;
  lines.forEach((line, index) => write(ctx, line, x + 16, start + index * lineHeight, size, TEXT, 550));
  if (node.ref) {
    write(ctx, MIND_MAP_REF_LABEL[node.ref.type].toLowerCase(), x + width - 8, y + 16, 10, node.color, 600);
  }
}

/** Gera o PNG do mapa e dispara o download. Devolve o nome do arquivo. */
export async function exportMindMapPng(map: MindMap): Promise<string> {
  if (typeof document === 'undefined') throw new Error('Sem navegador, sem imagem.');
  if (!map.nodes.length) throw new Error('O mapa ainda não tem nenhum nó.');
  try { await (document as Document & { fonts?: FontFaceSet }).fonts?.ready; } catch { /* fonte padrão serve */ }

  const limits = mapLimits(map);
  const planWidth = Math.max(1, limits.maxX - limits.minX);
  const planHeight = Math.max(1, limits.maxY - limits.minY);
  const scale = Math.min(1.5, Math.max(0.45, (TARGET_WIDTH - MARGIN * 2) / planWidth));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(planWidth * scale + MARGIN * 2);
  canvas.height = Math.round(planHeight * scale + MARGIN + HEADER);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não devolveu um canvas: não dá para gerar a imagem.');

  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  write(ctx, 'ORBE', MARGIN, 58, 26, '#34d399', 700);
  write(ctx, map.name.toUpperCase(), MARGIN, 92, 14, MUTED, 600);
  const summary = summaryOfMindMap(map);
  const footer = `${summary.nodes} ${summary.nodes === 1 ? 'nó' : 'nós'} · ${summary.edges} ${summary.edges === 1 ? 'ligação' : 'ligações'}${summary.linked ? ` · ${summary.linked} vinculado(s) ao ORBE` : ''} · ${new Date().toLocaleDateString('pt-BR')}`;
  write(ctx, footer, MARGIN, canvas.height - 22, 12, '#6b7684', 400);

  const origin = { x: MARGIN - limits.minX * scale, y: HEADER - limits.minY * scale };

  // Fios primeiro; os nós vêm por cima e escondem a ponta de cada linha.
  ctx.lineWidth = 1.6;
  for (const edge of map.edges) {
    const from = nodeById(map, edge.from);
    const to = nodeById(map, edge.to);
    if (!from || !to) continue;
    const a = { x: origin.x + from.x * scale, y: origin.y + from.y * scale };
    const b = { x: origin.x + to.x * scale, y: origin.y + to.y * scale };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.07 };
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mid.x, mid.y, b.x, b.y);
    ctx.strokeStyle = '#ffffff2e';
    ctx.stroke();
    if (edge.label) {
      ctx.font = `500 11px ${FONT}`;
      const labelWidth = ctx.measureText(edge.label).width;
      ctx.fillStyle = BACKGROUND;
      ctx.fillRect(mid.x - labelWidth / 2 - 5, mid.y - 16, labelWidth + 10, 16);
      write(ctx, edge.label, mid.x - labelWidth / 2, mid.y - 4, 11, MUTED, 500);
    }
  }
  for (const node of map.nodes) drawNode(ctx, node, origin, scale);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Não foi possível gerar a imagem.'))), 'image/png');
  });
  const fileName = mindMapFileName(map, 'png');
  downloadBlob(blob, fileName);
  return fileName;
}
