import { useMemo } from 'react';
import { CloudSun, Flower2, Leaf, Snowflake } from 'lucide-react';
import { mascotGreeting, type SeasonId } from '@/services/season';
import { cn } from '@/utils/date';

const ICONS: Record<SeasonId, typeof Leaf> = {
  summer: CloudSun,
  autumn: Leaf,
  winter: Snowflake,
  spring: Flower2,
};

const TONES: Record<SeasonId, string> = {
  summer: 'text-[var(--warn)]',
  autumn: 'text-[var(--ev-appointment,var(--accent))]',
  winter: 'text-[var(--ev-class,var(--accent))]',
  spring: 'text-[var(--ok)]',
};

/**
 * Mascote sazonal discreto: muda com a estação do ano (hemisfério sul) e
 * conversa com dados reais quando recebe um resumo. Não usa emoji nem imagem
 * externa; se move pouco e respeita “reduzir movimento”.
 */
export function SeasonalMascot({ name, summary, className }: { name?: string; summary?: string; className?: string }) {
  const { season, message } = useMemo(() => mascotGreeting(new Date(), name), [name]);
  const Icon = ICONS[season.id];
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <span
        className={cn(
          'mascot-float flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elev)]',
          TONES[season.id],
        )}
        aria-hidden="true"
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Mascote do ORBE · {season.label}</p>
        <p className="mt-0.5 text-[12.5px] leading-5 text-[var(--text-muted)]">{summary || message}</p>
      </div>
    </div>
  );
}
