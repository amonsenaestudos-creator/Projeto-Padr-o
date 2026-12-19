import { getGreeting } from '@/utils/date';

/**
 * Identidade visual do app: como você é chamado, o avatar, o tom da saudação,
 * a frase pessoal e a densidade da interface.
 *
 * Tudo é opcional e fica só neste aparelho (tabela `settings`). Nenhuma
 * pergunta é obrigatória: o app funciona igual sem preencher nada.
 */

export type GreetingTone = 'auto' | 'direto' | 'leve';
export type Density = 'comfortable' | 'compact';

export interface Identity {
  name: string;
  avatar: string;
  tone: GreetingTone;
  tagline: string;
  density: Density;
  onboarded: boolean;
}

/** Avatares simples (emoji) — sem upload de foto, sem nuvem. */
export const AVATARS = [
  '🌱', '🌿', '🪴', '🌻', '🍀', '☕', '🎧', '🎮',
  '🏋️', '📚', '💻', '🎨', '🚀', '🌙', '🔥', '🧠',
  '🫧', '🦉', '🐈', '🐕',
] as const;

export const GREETING_TONES: Array<{ value: GreetingTone; label: string; example: string }> = [
  { value: 'auto', label: 'Clássico', example: 'Bom dia, Ana' },
  { value: 'direto', label: 'Direto', example: 'Oi, Ana. Bora?' },
  { value: 'leve', label: 'Leve', example: 'E aí, Ana — sem pressa' },
];

export const DENSITIES: Array<{ value: Density; label: string; description: string }> = [
  { value: 'comfortable', label: 'Confortável', description: 'Mais respiro entre os cartões (padrão)' },
  { value: 'compact', label: 'Compacta', description: 'Cabe mais coisa na tela, bom para telas pequenas' },
];

const DEFAULT_AVATAR = '🌱';

export function parseIdentity(values: Record<string, string | undefined>): Identity {
  const tone = values.greeting_tone;
  const density = values.ui_density;
  return {
    name: (values.user_name ?? '').trim(),
    avatar: (values.user_avatar ?? '').trim() || DEFAULT_AVATAR,
    tone: tone === 'direto' || tone === 'leve' ? tone : 'auto',
    tagline: (values.user_tagline ?? '').trim(),
    density: density === 'compact' ? 'compact' : 'comfortable',
    onboarded: values.profile_onboarded === 'true',
  };
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? '';
}

export function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CR';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

/** Saudação pelo tom escolhido, mantendo o horário como referência. */
export function greetingFor(tone: GreetingTone, date = new Date()): string {
  if (tone === 'direto') {
    const h = date.getHours();
    return h < 12 ? 'Oi' : h < 18 ? 'E aí' : 'Boa noite';
  }
  if (tone === 'leve') {
    const h = date.getHours();
    return h < 12 ? 'Bom dia, sem pressa' : h < 18 ? 'Boa tarde, no seu ritmo' : 'Boa noite, devagar';
  }
  return getGreeting(date);
}

/** Aplica a densidade no elemento raiz (usada no CSS). */
export function applyDensity(density: Density): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.density = density;
}

/** Texto curto de boas-vindas com o nome, quando existir. */
export function greetingLine(identity: Identity, date = new Date()): string {
  const base = greetingFor(identity.tone, date);
  const first = firstName(identity.name);
  return first ? `${base}, ${first}` : base;
}
