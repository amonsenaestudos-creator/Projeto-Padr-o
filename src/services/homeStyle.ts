/**
 * Estilo do painel "Meu dia".
 *
 * Três presets de leitura e ordem, sem duplicar o sistema de personalização:
 * cada preset grava o mesmo `dash_layout` usado pelos widgets, então o usuário
 * continua podendo reordenar e ocultar seções depois.
 */

export type HomeStyle = 'panel' | 'agenda' | 'minimal';

export const HOME_STYLE_KEY = 'home_style';

export interface HomeStyleOption {
  id: HomeStyle;
  label: string;
  summary: string;
}

export const HOME_STYLES: HomeStyleOption[] = [
  { id: 'panel', label: 'Painel', summary: 'Cabeçalho baixo, cartões e leitura rápida. O padrão.' },
  { id: 'agenda', label: 'Agenda', summary: 'O dia vem primeiro: linha do tempo no topo, decisões logo abaixo.' },
  { id: 'minimal', label: 'Minimal', summary: 'Quase sem cartões: listas separadas por linhas e mais espaço.' },
];

const WIDGETS = ['attention', 'habits', 'resume', 'focus', 'timeline', 'week', 'plan', 'balance', 'quick', 'deadlines'] as const;
export type HomeWidgetId = (typeof WIDGETS)[number];

/** Ordem inicial de cada estilo. O usuário pode mudar depois em Personalizar. */
export const HOME_PRESETS: Record<HomeStyle, { order: HomeWidgetId[]; hidden: HomeWidgetId[] }> = {
  panel: {
    order: ['attention', 'habits', 'resume', 'focus', 'timeline', 'week', 'plan', 'balance', 'quick', 'deadlines'],
    hidden: [],
  },
  agenda: {
    order: ['timeline', 'attention', 'focus', 'habits', 'resume', 'week', 'plan', 'quick', 'balance', 'deadlines'],
    hidden: [],
  },
  minimal: {
    order: ['timeline', 'focus', 'habits', 'resume', 'attention', 'week', 'quick', 'plan', 'balance', 'deadlines'],
    hidden: ['plan', 'balance'],
  },
};

export function parseHomeStyle(raw: string | undefined | null): HomeStyle {
  return raw === 'agenda' || raw === 'minimal' || raw === 'panel' ? raw : 'panel';
}

/** Layout completo com todos os widgets, na ordem do preset. */
export function presetLayout(style: HomeStyle): { order: HomeWidgetId[]; hidden: HomeWidgetId[] } {
  const preset = HOME_PRESETS[style];
  const order = [...preset.order, ...WIDGETS.filter((id) => !preset.order.includes(id))];
  const hidden = WIDGETS.filter((id) => preset.hidden.includes(id));
  return { order, hidden };
}

export function homeStyleLabel(style: HomeStyle): string {
  return HOME_STYLES.find((option) => option.id === style)?.label ?? 'Painel';
}
