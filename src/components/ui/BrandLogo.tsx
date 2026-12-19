import { cn } from '@/utils/date';

const SIZES = { sm: 36, md: 40, lg: 52 } as const;
export type BrandSize = keyof typeof SIZES;

/**
 * Marca da Central de Rotina.
 *
 * Um ciclo (órbita) com um núcleo: a ideia de rotina que gira em volta do que
 * importa. Traço puro, na mesma linguagem dos ícones do app — sem imagem
 * externa, então acompanha o tema e a cor de destaque.
 */
export function BrandMark({ size = 'md', className }: { size?: BrandSize; className?: string }) {
  const px = SIZES[size];
  return (
    <span
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-[13px] border border-[color-mix(in_srgb,var(--accent)_35%,transparent)]',
        'bg-[linear-gradient(145deg,color-mix(in_srgb,var(--accent)_30%,var(--bg-elev)),color-mix(in_srgb,var(--accent)_7%,var(--bg-elev)))]',
        'shadow-[0_6px_16px_-8px_color-mix(in_srgb,var(--accent)_70%,transparent)]',
        className,
      )}
      style={{ width: px, height: px }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" width={Math.round(px * 0.62)} height={Math.round(px * 0.62)} fill="none" className="text-[var(--accent)]">
        <circle cx="16" cy="16" r="10.4" stroke="currentColor" strokeOpacity="0.42" strokeWidth="2" />
        <path d="M16 5.6a10.4 10.4 0 0 1 9 5.2" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="16" cy="16" r="2.7" fill="currentColor" />
        <circle cx="25.2" cy="11.4" r="1.9" fill="currentColor" />
      </svg>
    </span>
  );
}

interface BrandLogoProps {
  /** Nome do espaço — por padrão, o nome do app. */
  name?: string;
  subtitle?: string;
  size?: BrandSize;
  showText?: boolean;
  className?: string;
}

/** Marca + wordmark, usada na barra lateral e no topo do celular. */
export function BrandLogo({ name = 'Central de Rotina', subtitle = 'Organização pessoal', size = 'md', showText = true, className }: BrandLogoProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <BrandMark size={size} />
      {showText && (
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold tracking-[-0.02em]">{name || 'Central de Rotina'}</p>
          <p className="truncate text-[11px] font-medium text-[var(--text-soft)]">{subtitle}</p>
        </div>
      )}
    </div>
  );
}
