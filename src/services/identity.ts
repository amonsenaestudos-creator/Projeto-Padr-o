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
/** Estilo visual: "aurora" (gradientes e vidro) ou "calm" (superfícies lisas). */
export type UiStyle = 'aurora' | 'calm';
/** Fundo do app: aurora (padrão), liso ou grade sutil. */
export type BgStyle = 'aurora' | 'plain' | 'grid';

export interface Identity {
  name: string;
  /** Nome do espaço, aparece na barra lateral e no título da aba. */
  workspaceName: string;
  /** Nome que você dá ao assistente (opcional). */
  assistantName: string;
  background: BgStyle;
  avatar: string;
  tone: GreetingTone;
  tagline: string;
  density: Density;
  style: UiStyle;
  onboarded: boolean;
}

/** Avatares = ícones de traço (ver components/AvatarMark). Sem emoji, sem upload. */
export const AVATAR_KEYS = [
  'leaf', 'moon', 'sun', 'coffee', 'book', 'code', 'dumbbell', 'music',
  'plane', 'camera', 'pen', 'heart', 'star', 'mountain', 'bike', 'gamepad',
  'brain', 'palette', 'scissors', 'globe',
] as const;
export type AvatarKey = (typeof AVATAR_KEYS)[number];

const LEGACY_EMOJI: Record<string, AvatarKey> = {
  '🌱': 'leaf', '🌿': 'leaf', '🪴': 'leaf', '🌻': 'sun', '🍀': 'leaf',
  '☕': 'coffee', '🎧': 'music', '🎮': 'gamepad', '🏋️': 'dumbbell', '📚': 'book',
  '💻': 'code', '🎨': 'palette', '🚀': 'plane', '🌙': 'moon', '🔥': 'star',
  '🧠': 'brain', '🫧': 'globe', '🦉': 'moon', '🐈': 'heart', '🐕': 'heart',
};

/** Converte o que estiver salvo (chave nova, emoji antigo ou lixo) numa chave válida. */
export function normalizeAvatar(value: string | undefined | null): AvatarKey {
  const raw = (value ?? '').trim();
  if ((AVATAR_KEYS as readonly string[]).includes(raw)) return raw as AvatarKey;
  return LEGACY_EMOJI[raw] ?? 'leaf';
}

export function isAvatarKey(value: string): value is AvatarKey {
  return (AVATAR_KEYS as readonly string[]).includes(value);
}

export const GREETING_TONES: Array<{ value: GreetingTone; label: string; example: string }> = [
  { value: 'auto', label: 'Clássico', example: 'Bom dia, Ana' },
  { value: 'direto', label: 'Direto', example: 'Oi, Ana. Bora?' },
  { value: 'leve', label: 'Leve', example: 'E aí, Ana, sem pressa' },
];

export const UI_STYLES: Array<{ value: UiStyle; label: string; description: string }> = [
  { value: 'aurora', label: 'Aurora', description: 'Gradientes suaves e cartões de vidro (padrão)' },
  { value: 'calm', label: 'Sereno', description: 'Superfícies lisas, sem gradientes, mais sóbrio' },
];

export const BACKGROUNDS: Array<{ value: BgStyle; label: string; description: string }> = [
  { value: 'aurora', label: 'Papel', description: 'Fundo liso com uma sombra monocromática no topo (padrão)' },
  { value: 'plain', label: 'Liso', description: 'Fundo uniforme, sem nenhuma textura' },
  { value: 'grid', label: 'Grade', description: 'Pontilhado fino, lembra papel quadriculado' },
];

export const DENSITIES: Array<{ value: Density; label: string; description: string }> = [
  { value: 'comfortable', label: 'Confortável', description: 'Mais respiro entre os cartões (padrão)' },
  { value: 'compact', label: 'Compacta', description: 'Cabe mais coisa na tela, bom para telas pequenas' },
];

const DEFAULT_AVATAR: AvatarKey = 'leaf';

/** Limpa espaços extras e limita o tamanho, sem mudar maiúsculas nem acentos. */
export function cleanName(value: string | undefined | null, max = 60): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function parseIdentity(values: Record<string, string | undefined>): Identity {
  const tone = values.greeting_tone;
  const density = values.ui_density;
  return {
    name: cleanName(values.user_name, 60),
    workspaceName: cleanName(values.workspace_name, 40),
    assistantName: cleanName(values.assistant_name, 24),
    background: values.ui_bg === 'plain' || values.ui_bg === 'grid' ? values.ui_bg : 'aurora',
    avatar: normalizeAvatar(values.user_avatar) || DEFAULT_AVATAR,
    tone: tone === 'direto' || tone === 'leve' ? tone : 'auto',
    tagline: cleanName(values.user_tagline, 80),
    density: density === 'compact' ? 'compact' : 'comfortable',
    style: values.ui_style === 'calm' ? 'calm' : 'aurora',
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

/** Aplica o fundo no elemento raiz (CSS usa [data-bg]). */
export function applyBackground(background: BgStyle): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.bg = background;
}

/** Aplica o estilo visual no elemento raiz (CSS usa [data-style]). */
export function applyUiStyle(style: UiStyle): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.style = style;
}

/** Texto curto de boas-vindas com o nome, quando existir. */
export function greetingLine(identity: Identity, date = new Date()): string {
  const base = greetingFor(identity.tone, date);
  const first = firstName(identity.name);
  return first ? `${base}, ${first}` : base;
}
