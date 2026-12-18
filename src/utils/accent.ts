export type AccentKey = 'verde' | 'azul' | 'violeta' | 'rosa' | 'laranja' | 'turquesa';

export const ACCENTS: Array<{ key: AccentKey; label: string; hex: string }> = [
  { key: 'verde', label: 'Verde-menta', hex: '#1f8a67' },
  { key: 'azul', label: 'Azul', hex: '#3b6fd4' },
  { key: 'violeta', label: 'Violeta', hex: '#7c5cc4' },
  { key: 'rosa', label: 'Rosa', hex: '#c2518b' },
  { key: 'laranja', label: 'Laranja', hex: '#c4722a' },
  { key: 'turquesa', label: 'Turquesa', hex: '#0f8f9e' },
];

export const DEFAULT_ACCENT = ACCENTS[0]!;

export function normalizeAccent(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw;
  const preset = ACCENTS.find((a) => a.key === raw);
  return preset?.hex ?? DEFAULT_ACCENT.hex;
}

/** Aplica a cor de destaque mantendo contraste e variações coerentes nos dois temas. */
export function applyAccent(value: string | null | undefined): void {
  const hex = normalizeAccent(value);
  const root = document.documentElement;
  root.style.setProperty('--accent', hex);
  root.style.setProperty('--accent-hover', `color-mix(in srgb, ${hex} 84%, #000)`);
  root.style.setProperty('--accent-muted', `color-mix(in srgb, ${hex} 15%, var(--bg-elev))`);
  root.style.setProperty('--accent-soft', `color-mix(in srgb, ${hex} 11%, transparent)`);
  root.style.setProperty('--ring', `0 0 0 4px color-mix(in srgb, ${hex} 22%, transparent)`);
}
