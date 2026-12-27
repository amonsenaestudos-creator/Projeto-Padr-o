/**
 * Pontos de um gráfico de linha simples (SVG).
 *
 * Existe para o histórico de carga dos treinos: sem biblioteca de gráficos,
 * sem canvas e sem re-render caro. Função pura para poder testar a escala.
 */

export interface ChartGeometry {
  points: Array<{ x: number; y: number; value: number }>;
  path: string;
  areaPath: string;
  min: number;
  max: number;
  width: number;
  height: number;
}

/**
 * Converte valores em coordenadas. Valores iguais (carga repetida) viram uma
 * linha reta no meio, não uma divisão por zero. Com um valor só, o ponto fica
 * centralizado.
 */
export function chartGeometry(values: number[], width = 280, height = 90, padding = 8): ChartGeometry {
  const clean = values.filter((value) => Number.isFinite(value));
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const pad = Math.max(0, Math.min(padding, Math.floor(safeHeight / 3)));
  const min = clean.length > 0 ? Math.min(...clean) : 0;
  const max = clean.length > 0 ? Math.max(...clean) : 0;
  const span = max - min;
  const innerWidth = Math.max(1, safeWidth - pad * 2);
  const innerHeight = Math.max(1, safeHeight - pad * 2);
  const step = clean.length > 1 ? innerWidth / (clean.length - 1) : 0;
  const startX = clean.length > 1 ? pad : safeWidth / 2;

  const points = clean.map((value, index) => ({
    x: Math.round((startX + step * index) * 100) / 100,
    y: Math.round((pad + (span === 0 ? innerHeight / 2 : innerHeight - ((value - min) / span) * innerHeight)) * 100) / 100,
    value,
  }));

  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ');
  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = first && last && points.length > 1
    ? `${path} L${last.x} ${safeHeight - pad} L${first.x} ${safeHeight - pad} Z`
    : '';

  return { points, path, areaPath, min, max, width: safeWidth, height: safeHeight };
}
