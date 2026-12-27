import { describe, expect, it } from 'vitest';
import { chartGeometry } from './progressChart';

describe('gráfico de carga', () => {
  it('mantém os pontos dentro da área', () => {
    const chart = chartGeometry([10, 20, 15, 30], 200, 80, 8);
    expect(chart.points).toHaveLength(4);
    for (const point of chart.points) {
      expect(point.x).toBeGreaterThanOrEqual(8);
      expect(point.x).toBeLessThanOrEqual(192);
      expect(point.y).toBeGreaterThanOrEqual(8);
      expect(point.y).toBeLessThanOrEqual(72);
    }
  });

  it('carga maior fica acima no desenho', () => {
    const chart = chartGeometry([10, 30], 200, 80, 8);
    expect(chart.points[1]!.y).toBeLessThan(chart.points[0]!.y);
  });

  it('valores iguais viram linha reta no meio', () => {
    const chart = chartGeometry([20, 20, 20], 200, 80, 8);
    expect(new Set(chart.points.map((point) => point.y)).size).toBe(1);
    expect(chart.min).toBe(20);
    expect(chart.max).toBe(20);
  });

  it('um valor só fica centralizado', () => {
    const chart = chartGeometry([42], 200, 80, 8);
    expect(chart.points).toHaveLength(1);
    expect(chart.points[0]!.x).toBe(100);
    expect(chart.points[0]!.y).toBe(40);
    expect(chart.areaPath).toBe('');
  });

  it('ignora valores inválidos e não quebra sem dados', () => {
    const chart = chartGeometry([Number.NaN, 12, Number.POSITIVE_INFINITY]);
    expect(chart.points).toHaveLength(1);
    expect(chartGeometry([])).toMatchObject({ min: 0, max: 0, path: '' });
  });

  it('monta caminho com M no primeiro ponto e L nos demais', () => {
    const chart = chartGeometry([10, 20, 30], 200, 80, 8);
    expect(chart.path.startsWith('M')).toBe(true);
    expect(chart.path.match(/L/g)).toHaveLength(2);
    expect(chart.areaPath.endsWith('Z')).toBe(true);
  });
});
