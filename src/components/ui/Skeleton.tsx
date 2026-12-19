import { cn } from '@/utils/date';

interface Props {
  className?: string;
  width?: string | number;
  height?: number;
  rounded?: number;
}

/** Bloco de carregamento. Usa `aria-hidden` e um status acessível no container. */
export function Skeleton({ className, width = '100%', height = 14, rounded = 8 }: Props) {
  return (
    <span
      aria-hidden="true"
      className={cn('ui-skeleton block', className)}
      style={{ width, height, borderRadius: rounded }}
    />
  );
}

export function SkeletonList({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-2', className)} aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-elev)] p-3.5">
          <Skeleton width={`${58 + ((i * 13) % 30)}%`} height={13} />
          <Skeleton className="mt-2.5" width="38%" height={10} />
        </div>
      ))}
    </div>
  );
}
