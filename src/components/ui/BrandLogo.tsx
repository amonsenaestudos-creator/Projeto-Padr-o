import { cn } from '@/utils/date';

const SIZES = { sm: 36, md: 40, lg: 52 } as const;
export type BrandSize = keyof typeof SIZES;

/**
 * Marca da Central de Rotina.
 *
 * Um mostrador de dia: o ciclo da rotina é um anel aberto no canto superior
 * direito e o ponteiro aponta para fora dele. A ideia é simples: a rotina
 * organiza o dia, não o prende. Desenho chapado (tinta + cor de destaque),
 * sem gradiente, sem brilho, e legível a 16 px.
 */
export function BrandMark({ size = 'md', className }: { size?: BrandSize; className?: string }) {
  const px = SIZES[size];
  return (
    <span
      className={cn('relative flex shrink-0 items-center justify-center overflow-hidden', className)}
      style={{
        width: px,
        height: px,
        borderRadius: Math.round(px * 0.29),
        background: '#0d1411',
        boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--accent) 22%, transparent)',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" width={px} height={px} fill="none">
        {/* Anel do dia: 274° desenhados, abertura no canto superior direito. */}
        <circle
          cx="20"
          cy="21"
          r="11.4"
          stroke="var(--accent)"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeDasharray="54.8 17.4"
        />
        {/* Ponteiro apontando para a abertura: o dia tem saída. */}
        <path
          d="M20 21 28.1 12.9"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="20" cy="21" r="2.5" fill="#f1f7f4" />
        <circle cx="28.1" cy="12.9" r="2.5" fill="var(--accent)" />
      </svg>
    </span>
  );
}

interface BrandLogoProps {
  /** Nome do espaço, por padrão, o nome do app. */
  name?: string;
  subtitle?: string;
  size?: BrandSize;
  showText?: boolean;
  className?: string;
}

/** Marca + assinatura, usada na barra lateral, no topo do celular e na abertura. */
export function BrandLogo({ name = 'Central de Rotina', subtitle = 'Organização pessoal', size = 'md', showText = true, className }: BrandLogoProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <BrandMark size={size} />
      {showText && (
        <div className="min-w-0">
          <p
            className="truncate font-semibold leading-tight text-[var(--text)]"
            style={{ fontFamily: 'var(--font-display)', fontSize: 15.5, letterSpacing: '-0.01em' }}
          >
            {name || 'Central de Rotina'}
          </p>
          <p className="mt-0.5 truncate text-[9.5px] font-medium uppercase tracking-[0.13em] text-[var(--text-soft)]">{subtitle}</p>
        </div>
      )}
    </div>
  );
}
