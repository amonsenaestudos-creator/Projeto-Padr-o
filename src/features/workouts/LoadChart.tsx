import { useMemo } from 'react';
import type { ExerciseLog } from '@/services/exerciseLogs';
import { chartGeometry } from '@/services/progressChart';
import { formatDateBR } from '@/utils/date';

/**
 * Linha de carga por exercício, no estilo do histórico de treino:
 * o eixo X são as datas registradas e o Y é a carga em kg.
 */
export function LoadChart({ logs, exerciseName, height = 88 }: { logs: ExerciseLog[]; exerciseName: string; height?: number }) {
  const series = useMemo(() => logs
    .filter((log) => log.exerciseName.trim().toLowerCase() === exerciseName.trim().toLowerCase() && typeof log.weight === 'number')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .slice(-12), [logs, exerciseName]);

  const width = 280;
  const chart = useMemo(() => chartGeometry(series.map((log) => log.weight ?? 0), width, height, 8), [series, height]);
  const first = series[0];
  const last = series[series.length - 1];

  if (series.length === 0) {
    return (
      <p className="rounded-[10px] border border-dashed border-[var(--border)] px-2.5 py-3 text-[11px] leading-4 text-[var(--text-soft)]">
        Sem carga registrada para {exerciseName}. O gráfico aparece no segundo registro.
      </p>
    );
  }

  return (
    <figure className="min-w-0">
      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        width="100%"
        height={chart.height}
        role="img"
        aria-label={`Carga de ${exerciseName}: de ${chart.min} a ${chart.max} kg em ${series.length} registro(s)`}
        className="block w-full"
      >
        <defs>
          <linearGradient id={`load-fill-${series[0]?.id ?? 'x'}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={8}
            x2={chart.width - 8}
            y1={Math.round(chart.height * ratio)}
            y2={Math.round(chart.height * ratio)}
            stroke="var(--border)"
            strokeDasharray="2 4"
            strokeWidth={1}
          />
        ))}
        {chart.areaPath && (
          <path d={chart.areaPath} fill={`url(#load-fill-${series[0]?.id ?? 'x'})`} stroke="none" />
        )}
        <path d={chart.path} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {chart.points.map((point, index) => (
          <circle
            key={`${point.x}-${index}`}
            cx={point.x}
            cy={point.y}
            r={index === chart.points.length - 1 ? 3.4 : 2.2}
            fill={index === chart.points.length - 1 ? 'var(--accent)' : 'var(--bg-elev)'}
            stroke="var(--accent)"
            strokeWidth={1.6}
          />
        ))}
      </svg>
      <figcaption className="mt-0.5 flex items-center justify-between text-[10px] text-[var(--text-soft)]">
        <span>{first ? formatDateBR(first.date) : ''}</span>
        <span>{last ? `${last.weight} kg · ${formatDateBR(last.date)}` : ''}</span>
      </figcaption>
    </figure>
  );
}
