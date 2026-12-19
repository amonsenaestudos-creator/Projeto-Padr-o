import {
  Bike, BookOpen, BrainCircuit, Camera, Code2, Coffee, Dumbbell, Gamepad2, Globe2, Heart, Leaf, Moon,
  Mountain, Music2, Palette, PenLine, Plane, Scissors, Star, Sun, type LucideIcon,
} from 'lucide-react';
import { normalizeAvatar, type AvatarKey } from '@/services/identity';
import { cn } from '@/utils/date';

/**
 * Avatar do usuário: um ícone de traço (lucide) sobre um fundo tingido pelo
 * acento. Sem emoji, sem upload — combina com o resto do app e não pesa.
 */
export const AVATAR_ICONS: Record<AvatarKey, LucideIcon> = {
  leaf: Leaf,
  moon: Moon,
  sun: Sun,
  coffee: Coffee,
  book: BookOpen,
  code: Code2,
  dumbbell: Dumbbell,
  music: Music2,
  plane: Plane,
  camera: Camera,
  pen: PenLine,
  heart: Heart,
  star: Star,
  mountain: Mountain,
  bike: Bike,
  gamepad: Gamepad2,
  brain: BrainCircuit,
  palette: Palette,
  scissors: Scissors,
  globe: Globe2,
};

export const AVATAR_KEYS = Object.keys(AVATAR_ICONS) as AvatarKey[];

export const AVATAR_LABEL: Record<AvatarKey, string> = {
  leaf: 'Folha', moon: 'Lua', sun: 'Sol', coffee: 'Café', book: 'Livro', code: 'Código',
  dumbbell: 'Peso', music: 'Música', plane: 'Avião', camera: 'Câmera', pen: 'Caneta',
  heart: 'Coração', star: 'Estrela', mountain: 'Montanha', bike: 'Bicicleta', gamepad: 'Jogo',
  brain: 'Mente', palette: 'Paleta', scissors: 'Tesoura', globe: 'Globo',
};

interface Props {
  value: string;
  size?: number;
  className?: string;
  /** Fundo neutro em vez do acento (usado em superfícies já coloridas). */
  neutral?: boolean;
}

export function AvatarMark({ value, size = 44, className, neutral = false }: Props) {
  const key = normalizeAvatar(value);
  const Icon = AVATAR_ICONS[key];
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center border', className)}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        background: neutral
          ? 'color-mix(in srgb, var(--bg-elev) 72%, transparent)'
          : 'color-mix(in srgb, var(--accent) 14%, transparent)',
        borderColor: neutral ? 'var(--glass-border)' : 'color-mix(in srgb, var(--accent) 22%, var(--border))',
        color: 'var(--accent)',
      }}
      aria-hidden="true"
    >
      <Icon style={{ width: Math.round(size * 0.5), height: Math.round(size * 0.5) }} strokeWidth={1.9} />
    </span>
  );
}
