import { Music2 } from 'lucide-react';
import { cn } from '@/utils/date';

/**
 * Capa gerada a partir do nome.
 *
 * O app guarda links, não áudio nem arte oficial. Em vez de fingir uma capa,
 * cada playlist e faixa ganha um gradiente estável (mesmo nome, mesma cor) e as
 * iniciais do título. Capa de verdade, quando existir, entra por `src`.
 */

const PALETTES: Array<[string, string]> = [
  ['#1f6f5c', '#0f2b33'],
  ['#31527a', '#101c2c'],
  ['#6b4a7a', '#221428'],
  ['#8a5a2b', '#2a1c10'],
  ['#2f6f7a', '#0f2529'],
  ['#7a3f4f', '#2a1219'],
  ['#4f5d2f', '#1b2012'],
  ['#3d4a7a', '#141a2c'],
];

/** Hash simples e estável (FNV-1a) só para escolher a paleta. */
export function artSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function artGradient(seed: string): string {
  const palette = PALETTES[artSeed(seed) % PALETTES.length] ?? PALETTES[0]!;
  const angle = 120 + (artSeed(`${seed}:a`) % 90);
  return `linear-gradient(${angle}deg, ${palette[0]}, ${palette[1]})`;
}

export function artInitials(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '♪';
  const second = words.length > 1 ? words[1]?.[0] : words[0]?.[1];
  return `${first}${second ?? ''}`.toUpperCase();
}

interface Props {
  /** Nome usado para escolher a cor e as iniciais. */
  seed: string;
  /** Capa real (foto), quando existir. */
  src?: string | null;
  size?: number;
  radius?: number | string;
  /** Iniciais aparecem só a partir de 40px; abaixo disso, o ícone basta. */
  showInitials?: boolean;
  className?: string;
  label?: string;
}

export function Artwork({ seed, src, size = 44, radius = 12, showInitials, className, label }: Props) {
  const initials = showInitials ?? size >= 44;
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden', className)}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: src ? 'var(--bg-muted)' : artGradient(seed),
        color: '#fff',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
      }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    >
      {src ? (
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : initials ? (
        <span className="select-none font-semibold tracking-tight" style={{ fontSize: Math.max(11, Math.round(size * 0.34)) }}>
          {artInitials(seed) || <Music2 size={Math.round(size * 0.4)} />}
        </span>
      ) : (
        <Music2 size={Math.round(size * 0.45)} />
      )}
    </span>
  );
}
