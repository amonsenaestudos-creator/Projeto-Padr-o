/**
 * Personalização avançada + sistema de temas da Central de Rotina.
 *
 * Fonte única de verdade, salva na tabela `settings` (chave `customization`)
 * como JSON versionado. Compatível com as preferências antigas (accent_color,
 * ui_density, ui_bg, ui_style, assistant_name, nav_hidden, dash_layout,
 * theme): quando o JSON ainda não existe, os valores legados são usados.
 *
 * Aplicação visual: variáveis CSS no elemento raiz + atributos data-* lidos
 * pelo CSS (`src/styles/index.css`). Nenhum componente é duplicado por tema.
 */
import { ACCENTS, normalizeAccent } from '@/utils/accent';
import { AVATAR_KEYS, normalizeAvatar } from '@/services/identity';

/* ============================ Tipos base ================================ */

export type FontKey = 'inter' | 'rounded' | 'serif' | 'mono' | 'humanist';
export type CardStyle = 'soft' | 'flat' | 'glass' | 'outline' | 'sharp';
export type ButtonStyle = 'solid' | 'soft' | 'outline' | 'pill' | 'glow';
export type IconStyle = 'line' | 'bold' | 'soft';
export type ShadowStyle = 'none' | 'soft' | 'strong';
export type AnimSpeed = 'off' | 'slow' | 'normal' | 'fast';
export type Density = 'comfortable' | 'compact';
export type FontSize = 'small' | 'normal' | 'large' | 'xlarge';

export interface ThemeStyle {
  font: FontKey;
  headingFont?: FontKey;
  /** Gradiente do fundo da página (CSS `background-image`), ou 'none'. */
  gradient: string;
  /** Papel de parede opcional (data URL de imagem). */
  wallpaper?: string | null;
  /** 0–1: opacidade das superfícies em temas de vidro. */
  transparency: number;
  /** 0–24px: intensidade do blur (limitada de propósito por desempenho). */
  blur: number;
  cards: CardStyle;
  buttons: ButtonStyle;
  icons: IconStyle;
  radius: number;
  shadow: ShadowStyle;
  anim: AnimSpeed;
}

export interface ThemeTokens {
  bg?: string;
  elev?: string;
  elev2?: string;
  muted?: string;
  subtle?: string;
  inset?: string;
  text?: string;
  textMuted?: string;
  textSoft?: string;
  border?: string;
  borderStrong?: string;
  accent?: string;
  accentContrast?: string;
  ok?: string;
  warn?: string;
  danger?: string;
  info?: string;
  evClass?: string;
  evExam?: string;
  evAssignment?: string;
  evAppointment?: string;
  evWorkout?: string;
  evPersonal?: string;
  chartGrid?: string;
}

export interface ThemeDef {
  id: string;
  name: string;
  description: string;
  /** light/dark fixos ou auto (segue o tema claro/escuro do app). */
  mode: 'light' | 'dark' | 'auto';
  tokens: ThemeTokens;
  style: ThemeStyle;
  /** Temas próprios criados pelo usuário. */
  custom?: boolean;
  /** Temas oficiais que já vêm instalados; os demais ficam em "disponíveis". */
  available?: boolean;
}

export interface Customization {
  v: 1;
  activeThemeId: string;
  favoriteThemes: string[];
  customThemes: ThemeDef[];
  appearance: {
    accentColor: string;
    /** Cor de apoio (usada em destaques secundários quando os ajustes próprios estão ligados). */
    secondaryColor: string;
    palettes: string | null;
    density: Density;
    fontSize: FontSize;
    background: 'aurora' | 'plain' | 'grid';
    uiStyle: 'aurora' | 'calm';
    cornerRadius: number;
    shadow: ShadowStyle;
    borders: 'subtle' | 'normal' | 'strong';
    font: FontKey;
    /** Estilo dos cartões quando "usar meus ajustes por cima do tema" está ligado. */
    cardStyle: CardStyle;
    /** 0.6–1: opacidade das superfícies dos cartões nos ajustes próprios. */
    surfaceOpacity: number;
    /** Usar os ajustes de Aparência por cima do estilo do tema ativo. */
    overrideThemeStyle: boolean;
    animSpeed: AnimSpeed;
  };
  /** Painéis do dashboard (ordem/visibilidade dos widgets). */
  panels: DashboardPanel[];
  activePanelId: string;
  panelTemplates: Array<{ id: string; name: string; order: string[]; hidden: string[] }>;
  profiles: AppProfile[];
  activeProfileId: string;
  modules: ModulePrefs;
  assistant: AssistantPrefs;
  notifications: NotificationPrefs;
  navigation: { hidden: string[]; collapsedSections: string[] };
  behavior: { defaultLanding: string; weekStartsMonday: boolean; reduceMotion: boolean };
}

export interface DashboardPanel {
  id: string;
  name: string;
  order: string[];
  hidden: string[];
  /** Tamanho por widget; 'wide' só ocupa 2 colunas em telas ≥ md (nunca quebra no celular). */
  sizes?: Record<string, 'normal' | 'wide'>;
}

export interface AppProfile {
  id: string;
  name: string;
  panelId: string;
  favoriteModules: string[];
  priorityFocus: 'equilibrio' | 'estudos' | 'trabalho' | 'pessoal';
  activeStart: string;
  activeEnd: string;
  notifications: { categories: NotificationCategory[]; quietStart: string; quietEnd: string; priority: 'alta' | 'normal' | 'baixa' };
  assistantTone: AssistantTone;
  assistantProactivity: Proactivity;
  builtin?: boolean;
}

export type NotificationCategory = 'tarefas' | 'habitos' | 'eventos' | 'alarmes' | 'revisoes' | 'financas';
export type AssistantTone = 'direto' | 'acolhedor' | 'motivador' | 'neutro';
export type Proactivity = 'baixa' | 'media' | 'alta';
export type ResponseSize = 'curta' | 'media' | 'detalhada';

export interface AssistantPrefs {
  name: string;
  avatar: string;
  tone: AssistantTone;
  responseSize: ResponseSize;
  proactivity: Proactivity;
  suggestions: boolean;
  requireConfirmation: boolean;
  permissions: Record<string, boolean>;
  commands: Array<{ trigger: string; expansion: string }>;
}

export interface NotificationPrefs {
  enabled: boolean;
  categories: Record<NotificationCategory, boolean>;
  leadMinutes: number;
  quietStart: string;
  quietEnd: string;
  repeatEveryMin: number;
  priority: 'alta' | 'normal' | 'baixa';
  sound: boolean;
  vibration: boolean;
}

export interface ModulePrefs {
  agenda: { defaultView: 'day' | 'week'; showWeekend: boolean; dayStart: string; colors: 'theme' | 'classic' | 'vivid' };
  tasks: { defaultFilter: 'all' | 'today' | 'pending' | 'completed' | 'overdue'; sortBy: 'smart' | 'due' | 'priority' | 'title'; showEstimated: boolean; showCategory: boolean };
  habits: { defaultView: 'list' | 'compact'; defaultGoal: number; showStreak: boolean };
  studies: { period: 'bimestre' | 'trimestre' | 'semestre'; minGrade: number; minAttendance: number };
  finance: { currency: 'BRL' | 'USD' | 'EUR'; reportPeriod: 'month' | 'quarter' | 'year'; showBudgetAlerts: boolean };
}

/* ============================ Paletas e fontes ========================== */

export const PALETTES: Array<{ id: string; name: string; accent: string; hint: string }> = [
  { id: 'sage', name: 'Sage', accent: '#1f8a67', hint: 'verde calmo (padrão)' },
  { id: 'ocean', name: 'Oceano', accent: '#2563eb', hint: 'azul confiante' },
  { id: 'lavender', name: 'Lavanda', accent: '#8b5cf6', hint: 'violeta suave' },
  { id: 'rose', name: 'Rosa', accent: '#d6538a', hint: 'rosa quente' },
  { id: 'sunset', name: 'Pôr do sol', accent: '#c4722a', hint: 'laranja terroso' },
  { id: 'teal', name: 'Turquesa', accent: '#0f8f9e', hint: 'água viva' },
  { id: 'forest', name: 'Floresta', accent: '#3f7d3a', hint: 'verde profundo' },
  { id: 'crimson', name: 'Cereja', accent: '#c04545', hint: 'vermelho elegante' },
];

export const FONTS: Array<{ value: FontKey; label: string; sample: string }> = [
  { value: 'inter', label: 'Inter', sample: 'Clara e moderna (padrão)' },
  { value: 'rounded', label: 'Arredondada', sample: 'Geométrica e amigável' },
  { value: 'serif', label: 'Serifada', sample: 'Editorial e acolhedora' },
  { value: 'humanist', label: 'Humanista', sample: 'Leitura confortável' },
  { value: 'mono', label: 'Monoespaçada', sample: 'Técnica e retrô' },
];

const MODULE_IDS = ['agenda', 'tarefas', 'habitos', 'estudos', 'financas', 'assistente'] as const;
export const ASSISTANT_PERMISSION_LABELS: Record<string, string> = {
  tarefas: 'Criar, concluir e adiar tarefas',
  agenda: 'Consultar e falar de eventos',
  habitos: 'Falar de hábitos e treinos',
  estudos: 'Falar de notas e trabalhos',
  financas: 'Falar de finanças',
  lazer: 'Falar de lazer e diário',
};

export const DASH_WIDGET_IDS = ['attention', 'habits', 'focus', 'plan', 'timeline', 'balance', 'quick', 'deadlines'] as const;
export const DASH_WIDGET_LABELS: Record<string, string> = {
  attention: 'O que pede atenção',
  habits: 'Hábitos de hoje',
  focus: 'Foco agora + captura rápida',
  plan: 'Plano sugerido do dia',
  timeline: 'Agenda e rotina de hoje',
  balance: 'Equilíbrio das áreas',
  quick: 'Visão rápida',
  deadlines: 'Próximos prazos e atalhos',
};

export const MODULE_LABELS: Record<string, string> = {
  tarefas: 'Tarefas', agenda: 'Agenda', habitos: 'Hábitos', treinos: 'Treinos', estudos: 'Estudos',
  financas: 'Finanças', projetos: 'Projetos', lazer: 'Lazer', desenvolvimento: 'Desenvolvimento',
  diario: 'Diário', caixa: 'Caixa de entrada', anotacoes: 'Anotações', revisao: 'Revisão',
  trabalhos: 'Trabalhos', assistente: 'Assistente',
};

/* ============================ Temas oficiais ============================ */

const BASE_STYLE: ThemeStyle = {
  font: 'inter', gradient: 'none', wallpaper: null, transparency: 0.84, blur: 0,
  cards: 'soft', buttons: 'solid', icons: 'line', radius: 20, shadow: 'soft', anim: 'normal',
};

const style = (over: Partial<ThemeStyle>): ThemeStyle => ({ ...BASE_STYLE, ...over });

export const BUILTIN_THEMES: ThemeDef[] = [
  {
    id: 'aurora', name: 'Aurora', description: 'O visual original: brilhos suaves da cor de destaque, cartões sólidos e muito respiro.',
    mode: 'auto', tokens: {}, style: style({ gradient: 'aurora' }),
  },
  {
    id: 'kawaii', name: 'Hello Kitty / Kawaii', description: 'Rosa confeito, cantos bem arredondados, botões em pílula e fundo de docinho.',
    mode: 'light',
    tokens: {
      bg: '#fff3f8', elev: '#ffffff', elev2: '#fff9fc', muted: '#ffe6f1', subtle: '#fff8fb', inset: '#ffe0ee',
      text: '#4a2238', textMuted: '#8a5470', textSoft: '#a8738d', border: 'rgba(255, 95, 162, 0.18)', borderStrong: 'rgba(255, 95, 162, 0.34)',
      accent: '#ff5fa2', accentContrast: '#ffffff', ok: '#2aa889', warn: '#c77a1c', danger: '#d93a6e', info: '#5b8def',
    },
    style: style({
      font: 'rounded', gradient: 'radial-gradient(620px 320px at 8% -10%, #ffd6e8 0%, transparent 60%), radial-gradient(520px 300px at 100% 0%, #ffe9f3 0%, transparent 65%), linear-gradient(180deg, #fff6fa, #ffeef6)',
      radius: 24, cards: 'soft', buttons: 'pill', icons: 'soft', shadow: 'soft', anim: 'slow',
    }),
  },
  {
    id: 'dark', name: 'Dark', description: 'Escuro equilibrado com azul sereno, cartões macios e leitura confortável à noite.',
    mode: 'dark',
    tokens: {
      bg: '#0b0f14', elev: '#121922', elev2: '#18212c', muted: '#1a2431', subtle: '#0e141c', inset: '#080c11',
      text: '#eef3f8', textMuted: '#a3b2c2', textSoft: '#8494a6', border: 'rgba(255,255,255,0.09)', borderStrong: 'rgba(255,255,255,0.18)',
      accent: '#6ea8fe', accentContrast: '#06101f', ok: '#5fd3a6', warn: '#e6b35c', danger: '#f08a8a', info: '#8cb2f5',
    },
    style: style({ gradient: 'radial-gradient(700px 360px at 100% -10%, rgba(110,168,254,0.16), transparent 65%), linear-gradient(180deg, #0b0f14, #0d1219)', radius: 14, anim: 'normal' }),
  },
  {
    id: 'light', name: 'Light', description: 'Claro e direto, com azul vivo, cantos discretos e sombras leves.',
    mode: 'light',
    tokens: {
      bg: '#f6f8fb', elev: '#ffffff', elev2: '#ffffff', muted: '#eef2f7', subtle: '#fafbfd', inset: '#e6ebf2',
      text: '#141922', textMuted: '#4f5b6b', textSoft: '#6f7c8d', border: 'rgba(20,25,34,0.10)', borderStrong: 'rgba(20,25,34,0.2)',
      accent: '#2563eb', accentContrast: '#ffffff',
    },
    style: style({ gradient: 'linear-gradient(180deg, #f8fafd, #eef2f8)', radius: 12, cards: 'flat', shadow: 'soft' }),
  },
  {
    id: 'glass', name: 'Glassmorphism', description: 'Vidro fosco azul com blur moderado, transparência e brilho suave nas bordas.',
    mode: 'dark',
    tokens: {
      bg: '#0f172a', elev: 'rgba(255,255,255,0.08)', elev2: 'rgba(255,255,255,0.11)', muted: 'rgba(255,255,255,0.07)', subtle: 'rgba(255,255,255,0.04)', inset: 'rgba(0,0,0,0.2)',
      text: '#f1f5f9', textMuted: '#cbd5e1', textSoft: '#a8b6c8', border: 'rgba(255,255,255,0.16)', borderStrong: 'rgba(255,255,255,0.28)',
      accent: '#7dd3fc', accentContrast: '#082f49', ok: '#6ee7b7', warn: '#fcd34d', danger: '#fda4af', info: '#93c5fd',
    },
    style: style({
      gradient: 'radial-gradient(600px 400px at 12% 0%, rgba(125,211,252,0.35), transparent 62%), radial-gradient(560px 380px at 95% 10%, rgba(167,139,250,0.35), transparent 62%), linear-gradient(160deg, #0b1222, #172554)',
      transparency: 0.55, blur: 16, cards: 'glass', buttons: 'soft', radius: 22, shadow: 'strong',
    }),
  },
  {
    id: 'liquid', name: 'Liquid Glass', description: 'Gotas de vidro líquido: mais arredondado, blur um pouco maior e reflexos ciano.',
    mode: 'dark',
    tokens: {
      bg: '#07111f', elev: 'rgba(255,255,255,0.10)', elev2: 'rgba(255,255,255,0.14)', muted: 'rgba(255,255,255,0.08)', subtle: 'rgba(255,255,255,0.045)', inset: 'rgba(0,0,0,0.22)',
      text: '#f0f9ff', textMuted: '#c7e0ec', textSoft: '#a2c4d4', border: 'rgba(165,243,252,0.24)', borderStrong: 'rgba(165,243,252,0.42)',
      accent: '#67e8f9', accentContrast: '#052e36', ok: '#5eead4', warn: '#fde68a', danger: '#fda4af', info: '#a5b4fc',
    },
    style: style({
      gradient: 'radial-gradient(520px 360px at 20% -10%, rgba(103,232,249,0.4), transparent 60%), radial-gradient(620px 420px at 100% 20%, rgba(129,140,248,0.42), transparent 62%), linear-gradient(165deg, #06101d, #102a43)',
      transparency: 0.45, blur: 22, cards: 'glass', buttons: 'pill', icons: 'soft', radius: 26, shadow: 'strong',
    }),
  },
  {
    id: 'cyberpunk', name: 'Cyberpunk', description: 'Neon amarelo e magenta sobre roxo profundo, cantos retos, fonte técnica e brilho nos botões.',
    mode: 'dark',
    tokens: {
      bg: '#07050f', elev: '#100d1c', elev2: '#161126', muted: '#1a1430', subtle: '#0c0916', inset: '#05030b',
      text: '#f4f1ff', textMuted: '#c4b5fd', textSoft: '#a78bfa', border: 'rgba(0,240,255,0.28)', borderStrong: 'rgba(255,46,136,0.55)',
      accent: '#fcee0a', accentContrast: '#0a0612', ok: '#34f5c5', warn: '#ffb86b', danger: '#ff2e88', info: '#00f0ff',
      evClass: '#00f0ff', evExam: '#ff2e88', evAppointment: '#fcee0a', evWorkout: '#c084fc', evPersonal: '#94a3b8',
    },
    style: style({
      font: 'mono', gradient: 'linear-gradient(120deg, rgba(255,46,136,0.22) 0%, transparent 32%), linear-gradient(300deg, rgba(0,240,255,0.2) 0%, transparent 30%), #07050f',
      radius: 4, cards: 'outline', buttons: 'glow', icons: 'bold', shadow: 'strong', anim: 'fast',
    }),
  },
  {
    id: 'cozy', name: 'Cozy / Beige', description: 'Papel creme, terracota e fonte serifada para uma sensação de caderno e café.',
    mode: 'light',
    tokens: {
      bg: '#f4ede2', elev: '#fffdf8', elev2: '#fffaf3', muted: '#ebe0d0', subtle: '#faf5ed', inset: '#e3d6c3',
      text: '#3b2c20', textMuted: '#745f4b', textSoft: '#907a64', border: 'rgba(59,44,32,0.13)', borderStrong: 'rgba(59,44,32,0.25)',
      accent: '#b5653c', accentContrast: '#ffffff', ok: '#4f8a5b', warn: '#b7791f', danger: '#b54a3a', info: '#4c6fa5',
    },
    style: style({
      font: 'serif', gradient: 'radial-gradient(600px 300px at 100% 0%, rgba(214,166,120,0.35), transparent 65%), linear-gradient(180deg, #f8f1e7, #f0e6d8)',
      radius: 18, cards: 'soft', buttons: 'soft', icons: 'soft', shadow: 'soft', anim: 'slow',
    }),
  },
  {
    id: 'lavender', name: 'Lavender', description: 'Lilás suave com roxo vibrante, pílulas e cantos generosos.',
    mode: 'light',
    tokens: {
      bg: '#f5f1ff', elev: '#ffffff', elev2: '#fbf9ff', muted: '#ebe3ff', subtle: '#faf8ff', inset: '#e2d7ff',
      text: '#2c2145', textMuted: '#67588a', textSoft: '#8573a6', border: 'rgba(76, 48, 132, 0.12)', borderStrong: 'rgba(76, 48, 132, 0.24)',
      accent: '#8b5cf6', accentContrast: '#ffffff', ok: '#3aa981', warn: '#c2831f', danger: '#d05278', info: '#5b7cfa',
    },
    style: style({
      font: 'rounded', gradient: 'radial-gradient(560px 320px at 0% 0%, #e4d8ff, transparent 62%), radial-gradient(520px 300px at 100% 10%, #f3e2ff, transparent 65%), linear-gradient(180deg, #f8f4ff, #f1ebff)',
      radius: 22, cards: 'soft', buttons: 'pill', icons: 'soft', shadow: 'soft',
    }),
  },
  {
    id: 'amoled', name: 'AMOLED', description: 'Preto absoluto para gastar menos bateria e destacar só o essencial, sem sombras.',
    mode: 'dark',
    tokens: {
      bg: '#000000', elev: '#070707', elev2: '#0b0b0b', muted: '#111111', subtle: '#050505', inset: '#000000',
      text: '#f5f5f5', textMuted: '#a3a3a3', textSoft: '#808080', border: 'rgba(255,255,255,0.12)', borderStrong: 'rgba(255,255,255,0.24)',
      accent: '#00e5a0', accentContrast: '#001a12', ok: '#00e5a0', warn: '#f5c451', danger: '#ff7b7b', info: '#7db4ff',
    },
    style: style({ gradient: 'none', radius: 10, cards: 'flat', buttons: 'solid', icons: 'line', shadow: 'none' }),
  },
  {
    id: 'fluent', name: 'Fluent / Windows', description: 'Azul Windows, cantos curtos, superfícies leves e um toque sutil de vidro.',
    mode: 'light',
    tokens: {
      bg: '#f3f6fb', elev: '#ffffff', elev2: '#fbfcfe', muted: '#e9eef7', subtle: '#f7f9fc', inset: '#dfe6f2',
      text: '#1b1f24', textMuted: '#566170', textSoft: '#74808f', border: 'rgba(27,31,36,0.10)', borderStrong: 'rgba(27,31,36,0.22)',
      accent: '#0067c0', accentContrast: '#ffffff', ok: '#0f7b5f', warn: '#9d5d00', danger: '#c42b1c', info: '#0067c0',
    },
    style: style({
      gradient: 'radial-gradient(620px 320px at 100% -10%, rgba(0,103,192,0.16), transparent 62%), linear-gradient(180deg, #f5f8fd, #edf2fa)',
      radius: 8, cards: 'glass', buttons: 'soft', icons: 'line', shadow: 'soft', transparency: 0.82, blur: 10,
    }),
  },
  {
    id: 'minimal', name: 'Sereno', description: 'Minimalista e calmo: superfícies discretas, linhas finas, cantos retos e zero sombra.',
    mode: 'auto', tokens: {},
    style: style({ gradient: 'none', radius: 6, cards: 'flat', buttons: 'outline', icons: 'line', shadow: 'none', anim: 'normal' }),
  },
  {
    id: 'vibrante', name: 'Vibrante', description: 'Paleta viva e expressiva: rosa-magenta, pêssego e violeta sobre papel quente, botões e títulos com personalidade.',
    mode: 'light',
    tokens: {
      bg: '#fff7f2', elev: '#ffffff', elev2: '#fffcfa', muted: '#ffe7dc', subtle: '#fff3ec', inset: '#ffdccd',
      text: '#2a1230', textMuted: '#6a4a6a', textSoft: '#8f6f8c', border: 'rgba(180, 52, 112, 0.18)', borderStrong: 'rgba(180, 52, 112, 0.36)',
      accent: '#e11d74', accentContrast: '#ffffff', ok: '#0e9f7a', warn: '#c06a00', danger: '#cf2d4f', info: '#6d4bd8',
    },
    style: style({
      font: 'rounded', headingFont: 'serif',
      gradient: 'radial-gradient(680px 340px at 100% -10%, rgba(255, 159, 28, 0.22), transparent 62%), radial-gradient(520px 320px at 0% 0%, rgba(225, 29, 116, 0.14), transparent 60%), linear-gradient(180deg, #fff9f4, #fff1ea)',
      radius: 20, cards: 'soft', buttons: 'pill', icons: 'bold', shadow: 'strong', anim: 'normal', transparency: 0.9, blur: 0,
    }),
  },
  {
    id: 'abismo', name: 'Abismo', description: 'Tema profundo: azul-marinho quase preto com turquesa submerso, bordas finas e foco no conteúdo.',
    mode: 'dark',
    tokens: {
      bg: '#050b12', elev: '#0b1622', elev2: '#102030', muted: '#12283a', subtle: '#07111b', inset: '#03070c',
      text: '#e8f4fb', textMuted: '#9db8c9', textSoft: '#7a97a9', border: 'rgba(120, 200, 230, 0.16)', borderStrong: 'rgba(120, 200, 230, 0.32)',
      accent: '#38bdf8', accentContrast: '#03141f', ok: '#4ade9f', warn: '#f2c063', danger: '#fb8a8a', info: '#7dd3fc',
    },
    style: style({
      gradient: 'radial-gradient(720px 380px at 15% -15%, rgba(56,189,248,0.22), transparent 62%), radial-gradient(640px 360px at 100% 0%, rgba(45,212,191,0.14), transparent 60%), linear-gradient(180deg, #050b12, #07111b)',
      radius: 16, cards: 'soft', buttons: 'soft', icons: 'line', shadow: 'strong', anim: 'off',
    }),
  },
  {
    id: 'noturno', name: 'Floresta noturna', description: 'Tema profundo: verde-musgo escuro com menta suave, cantos médios e leitura calma à noite.',
    mode: 'dark',
    tokens: {
      bg: '#07100c', elev: '#0d1a14', elev2: '#12241b', muted: '#163024', subtle: '#0a1510', inset: '#040a07',
      text: '#e9f5ee', textMuted: '#a2bdb0', textSoft: '#7f9c8e', border: 'rgba(160, 220, 190, 0.15)', borderStrong: 'rgba(160, 220, 190, 0.3)',
      accent: '#5eead4', accentContrast: '#04201a', ok: '#6ee7a8', warn: '#ecc46a', danger: '#f59b9b', info: '#93c5fd',
    },
    style: style({
      gradient: 'radial-gradient(680px 360px at 100% -10%, rgba(94,234,212,0.18), transparent 62%), linear-gradient(180deg, #07100c, #0b1711)',
      radius: 16, cards: 'soft', buttons: 'soft', icons: 'line', shadow: 'strong', anim: 'off',
    }),
  },
  {
    id: 'vinho', name: 'Vinho profundo', description: 'Tema profundo: vinho escuro com dourado rosado, ar editorial e destaque sofisticado.',
    mode: 'dark',
    tokens: {
      bg: '#120709', elev: '#1e0d12', elev2: '#2a1218', muted: '#35171f', subtle: '#180a0e', inset: '#0b0406',
      text: '#fbeef0', textMuted: '#d3b3b9', textSoft: '#b59098', border: 'rgba(240, 190, 200, 0.15)', borderStrong: 'rgba(240, 190, 200, 0.3)',
      accent: '#f0a6b8', accentContrast: '#2a0a12', ok: '#7fd6a8', warn: '#ecc46a', danger: '#ff8a8a', info: '#b8b0f0',
    },
    style: style({
      font: 'serif', gradient: 'radial-gradient(620px 340px at 0% 0%, rgba(240,166,184,0.16), transparent 62%), linear-gradient(180deg, #120709, #190b0f)',
      radius: 14, cards: 'soft', buttons: 'outline', icons: 'line', shadow: 'strong', anim: 'off',
    }),
  },
  {
    id: 'pessego', name: 'Pêssego', description: 'Tema leve: pêssego clarinho com coral suave, cantos arredondados e ar de manhã tranquila.',
    mode: 'light',
    tokens: {
      bg: '#fff6f1', elev: '#ffffff', elev2: '#fffbf8', muted: '#ffe9dd', subtle: '#fffaf7', inset: '#ffdfd0',
      text: '#3d241d', textMuted: '#7d5a4e', textSoft: '#a07d70', border: 'rgba(196, 94, 64, 0.14)', borderStrong: 'rgba(196, 94, 64, 0.28)',
      accent: '#e0684a', accentContrast: '#ffffff', ok: '#2f9e7a', warn: '#b8781a', danger: '#c9443f', info: '#4f7fd0',
    },
    style: style({
      font: 'rounded', gradient: 'radial-gradient(600px 300px at 100% 0%, #ffe0d1, transparent 62%), linear-gradient(180deg, #fff8f4, #fff1e9)',
      radius: 22, cards: 'soft', buttons: 'pill', icons: 'soft', shadow: 'soft', anim: 'off',
    }),
  },
  {
    id: 'menta', name: 'Menta', description: 'Tema leve: branco mentolado com verde fresco, superfícies limpas e foco em leitura.',
    mode: 'light',
    tokens: {
      bg: '#f2fbf7', elev: '#ffffff', elev2: '#f8fefb', muted: '#e0f5ec', subtle: '#f7fdfa', inset: '#d2efe3',
      text: '#173029', textMuted: '#4c6d62', textSoft: '#739187', border: 'rgba(23, 80, 63, 0.12)', borderStrong: 'rgba(23, 80, 63, 0.24)',
      accent: '#159a76', accentContrast: '#ffffff', ok: '#1a9a72', warn: '#b47a16', danger: '#c94848', info: '#3f7fc4',
    },
    style: style({
      font: 'humanist', gradient: 'radial-gradient(640px 320px at 0% 0%, #d6f3e7, transparent 62%), linear-gradient(180deg, #f6fdfa, #ecfaf4)',
      radius: 14, cards: 'soft', buttons: 'soft', icons: 'line', shadow: 'soft', anim: 'off',
    }),
  },
  {
    id: 'papel', name: 'Papel azul', description: 'Tema leve: papel azul-acinzentado com tinta azul, linhas discretas e cara de caderno limpo.',
    mode: 'light',
    tokens: {
      bg: '#f4f8fd', elev: '#ffffff', elev2: '#fbfdff', muted: '#e6eef8', subtle: '#f8fbff', inset: '#dbe6f3',
      text: '#1c2b3a', textMuted: '#4f6377', textSoft: '#75899d', border: 'rgba(28, 43, 58, 0.11)', borderStrong: 'rgba(28, 43, 58, 0.23)',
      accent: '#3b6fb6', accentContrast: '#ffffff', ok: '#2c8f73', warn: '#a8731c', danger: '#c24747', info: '#3b6fb6',
    },
    style: style({
      font: 'humanist', gradient: 'linear-gradient(180deg, #f7fafe, #eef4fb)',
      radius: 10, cards: 'flat', buttons: 'soft', icons: 'line', shadow: 'soft', anim: 'off',
    }),
  },
];

export const THEME_BY_ID = (id: string, custom: ThemeDef[] = []): ThemeDef =>
  custom.find((t) => t.id === id) ?? BUILTIN_THEMES.find((t) => t.id === id) ?? BUILTIN_THEMES[0]!;

/* ============================ Defaults ================================== */

const DEFAULT_PROFILES: AppProfile[] = [
  {
    id: 'letivo', name: 'Letivo', panelId: 'padrao', favoriteModules: ['tarefas', 'agenda', 'estudos', 'trabalhos', 'habitos'],
    priorityFocus: 'estudos', activeStart: '06:30', activeEnd: '22:30',
    notifications: { categories: ['tarefas', 'eventos', 'habitos', 'revisoes'], quietStart: '22:30', quietEnd: '06:30', priority: 'normal' },
    assistantTone: 'acolhedor', assistantProactivity: 'media', builtin: true,
  },
  {
    id: 'ferias', name: 'Férias', panelId: 'padrao', favoriteModules: ['tarefas', 'agenda', 'lazer', 'habitos', 'diario'],
    priorityFocus: 'pessoal', activeStart: '08:00', activeEnd: '23:00',
    notifications: { categories: ['eventos', 'habitos'], quietStart: '23:00', quietEnd: '08:00', priority: 'baixa' },
    assistantTone: 'acolhedor', assistantProactivity: 'baixa', builtin: true,
  },
  {
    id: 'provas', name: 'Semana de provas', panelId: 'estudos', favoriteModules: ['estudos', 'tarefas', 'agenda', 'revisao'],
    priorityFocus: 'estudos', activeStart: '06:00', activeEnd: '23:00',
    notifications: { categories: ['tarefas', 'eventos', 'revisoes', 'alarmes'], quietStart: '23:00', quietEnd: '06:00', priority: 'alta' },
    assistantTone: 'direto', assistantProactivity: 'alta', builtin: true,
  },
  {
    id: 'trabalho', name: 'Trabalho', panelId: 'foco', favoriteModules: ['tarefas', 'agenda', 'projetos', 'financas', 'anotacoes'],
    priorityFocus: 'trabalho', activeStart: '08:00', activeEnd: '19:00',
    notifications: { categories: ['tarefas', 'eventos'], quietStart: '19:00', quietEnd: '08:00', priority: 'normal' },
    assistantTone: 'direto', assistantProactivity: 'alta', builtin: true,
  },
  {
    id: 'pessoal', name: 'Pessoal', panelId: 'padrao', favoriteModules: ['tarefas', 'habitos', 'diario', 'financas', 'lazer'],
    priorityFocus: 'pessoal', activeStart: '08:00', activeEnd: '22:30',
    notifications: { categories: ['habitos', 'eventos'], quietStart: '22:00', quietEnd: '07:30', priority: 'baixa' },
    assistantTone: 'acolhedor', assistantProactivity: 'baixa', builtin: true,
  },
  {
    id: 'personalizado', name: 'Personalizado', panelId: 'padrao', favoriteModules: ['tarefas', 'agenda', 'habitos'],
    priorityFocus: 'equilibrio', activeStart: '07:00', activeEnd: '22:30',
    notifications: { categories: ['tarefas', 'habitos', 'eventos', 'alarmes', 'revisoes', 'financas'], quietStart: '22:30', quietEnd: '07:00', priority: 'normal' },
    assistantTone: 'neutro', assistantProactivity: 'media', builtin: true,
  },
];

const DEFAULT_PANELS: DashboardPanel[] = [
  { id: 'padrao', name: 'Painel padrão', order: [...DASH_WIDGET_IDS], hidden: [], sizes: {} },
  {
    id: 'estudos', name: 'Modo estudos', order: ['attention', 'focus', 'plan', 'habits', 'deadlines', 'timeline', 'quick', 'balance'],
    hidden: ['balance', 'timeline'], sizes: {},
  },
  {
    id: 'foco', name: 'Modo foco', order: ['focus', 'attention', 'deadlines', 'habits', 'plan', 'quick', 'timeline', 'balance'],
    hidden: ['balance', 'quick', 'plan', 'timeline'], sizes: {},
  },
];

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  tarefas: 'Tarefas e prazos',
  habitos: 'Hábitos e treinos',
  eventos: 'Eventos e compromissos',
  alarmes: 'Alarmes',
  revisoes: 'Revisões e fechamento do dia',
  financas: 'Finanças e contas',
};

const allCategories = (value: boolean): Record<NotificationCategory, boolean> => ({
  tarefas: value, habitos: value, eventos: value, alarmes: value, revisoes: value, financas: value,
});

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  enabled: true, categories: { tarefas: true, habitos: true, eventos: true, alarmes: true, revisoes: false, financas: false },
  leadMinutes: 10, quietStart: '22:30', quietEnd: '07:00', repeatEveryMin: 0, priority: 'normal', sound: true, vibration: true,
};

export const DEFAULT_ASSISTANT: AssistantPrefs = {
  name: '', avatar: 'sparkles', tone: 'acolhedor', responseSize: 'media', proactivity: 'media',
  suggestions: true, requireConfirmation: true,
  permissions: { tarefas: true, agenda: true, habitos: true, estudos: true, financas: true, lazer: true },
  commands: [],
};

export const DEFAULT_MODULES: ModulePrefs = {
  agenda: { defaultView: 'day', showWeekend: true, dayStart: '06:00', colors: 'theme' },
  tasks: { defaultFilter: 'all', sortBy: 'smart', showEstimated: true, showCategory: true },
  habits: { defaultView: 'list', defaultGoal: 1, showStreak: true },
  studies: { period: 'bimestre', minGrade: 6, minAttendance: 75 },
  finance: { currency: 'BRL', reportPeriod: 'month', showBudgetAlerts: true },
};

export function defaultCustomization(): Customization {
  return {
    v: 1, activeThemeId: 'aurora', favoriteThemes: [], customThemes: [],
    appearance: {
      accentColor: ACCENTS[0]!.hex, secondaryColor: '#3b6ea5', palettes: 'sage', density: 'comfortable', fontSize: 'normal',
      background: 'aurora', uiStyle: 'aurora', cornerRadius: 20, shadow: 'soft', borders: 'normal', font: 'inter',
      cardStyle: 'soft', surfaceOpacity: 1, overrideThemeStyle: false, animSpeed: 'normal',
    },
    panels: DEFAULT_PANELS.map((p) => ({ ...p, order: [...p.order], hidden: [...p.hidden], sizes: {} })),
    activePanelId: 'padrao',
    panelTemplates: [
      { id: 'tpl_foco', name: 'Modelo: foco total', order: ['focus', 'attention', 'deadlines', 'habits', 'plan', 'quick', 'timeline', 'balance'], hidden: ['plan', 'quick', 'timeline', 'balance'] },
      { id: 'tpl_estudos', name: 'Modelo: estudos', order: ['attention', 'focus', 'plan', 'habits', 'deadlines', 'timeline', 'quick', 'balance'], hidden: ['balance', 'timeline'] },
    ],
    profiles: DEFAULT_PROFILES.map((p) => ({ ...p, favoriteModules: [...p.favoriteModules], notifications: { ...p.notifications, categories: [...p.notifications.categories] } })),
    activeProfileId: 'letivo', modules: JSON.parse(JSON.stringify(DEFAULT_MODULES)), assistant: initAssistant(), notifications: { ...DEFAULT_NOTIFICATIONS, categories: { ...DEFAULT_NOTIFICATIONS.categories } },
    navigation: { hidden: [], collapsedSections: [] },
    behavior: { defaultLanding: '/', weekStartsMonday: true, reduceMotion: false },
  };
}

function initAssistant(legacyName?: string, legacyAvatar?: string): AssistantPrefs {
  return {
    ...DEFAULT_ASSISTANT,
    name: (legacyName ?? '').trim().slice(0, 24),
    avatar: legacyAvatar ? normalizeAvatar(legacyAvatar) : 'sparkles',
    permissions: { ...DEFAULT_ASSISTANT.permissions },
    commands: [],
  };
}

/* ============================ Validação ================================= */

export function isHexColor(value: unknown): boolean {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}
export function normalizeHex(value: unknown, fallback: string): string {
  return isHexColor(value) ? String(value).trim().toLowerCase() : fallback;
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));
const str = (v: unknown, fallback: string, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);
const timeStr = (v: unknown, fallback: string) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

const isWallpaper = (v: unknown): string | null =>
  typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.test(v) && v.length <= 2_000_000 ? v : null;

export function sanitizeThemeStyle(raw: unknown, base: ThemeStyle = BASE_STYLE): ThemeStyle {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = typeof r.transparency === 'number' && Number.isFinite(r.transparency) ? r.transparency : base.transparency;
  const blur = typeof r.blur === 'number' && Number.isFinite(r.blur) ? r.blur : base.blur;
  const radius = typeof r.radius === 'number' && Number.isFinite(r.radius) ? r.radius : base.radius;
  return {
    font: oneOf(r.font, ['inter', 'rounded', 'serif', 'mono', 'humanist'] as const, base.font),
    headingFont: r.headingFont === undefined ? base.headingFont : oneOf(r.headingFont, ['inter', 'rounded', 'serif', 'mono', 'humanist'] as const, base.font),
    gradient: typeof r.gradient === 'string' && r.gradient.length <= 600 && !/url\s*\(|expression|javascript:/i.test(r.gradient) ? r.gradient : base.gradient,
    wallpaper: r.wallpaper === null ? null : (isWallpaper(r.wallpaper) ?? base.wallpaper ?? null),
    transparency: Math.round(Math.min(1, Math.max(0.35, num)) * 100) / 100,
    blur: clamp(blur, 0, 24),
    cards: oneOf(r.cards, ['soft', 'flat', 'glass', 'outline', 'sharp'] as const, base.cards),
    buttons: oneOf(r.buttons, ['solid', 'soft', 'outline', 'pill', 'glow'] as const, base.buttons),
    icons: oneOf(r.icons, ['line', 'bold', 'soft'] as const, base.icons),
    radius: clamp(radius, 0, 28),
    shadow: oneOf(r.shadow, ['none', 'soft', 'strong'] as const, base.shadow),
    anim: oneOf(r.anim, ['off', 'slow', 'normal', 'fast'] as const, base.anim),
  };
}

export function sanitizeTheme(raw: unknown, existing?: ThemeDef): ThemeDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = existing?.id ?? (/^[a-z0-9_-]{2,40}$/i.test(String(r.id ?? '')) ? String(r.id) : '');
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 40) : '';
  if (!id || !name) return null;
  const tokensRaw = (r.tokens && typeof r.tokens === 'object' ? r.tokens : {}) as Record<string, unknown>;
  const baseTokens = existing?.tokens ?? {};
  const tokens: ThemeTokens = {};
  const keys: Array<keyof ThemeTokens> = ['bg', 'elev', 'elev2', 'muted', 'subtle', 'inset', 'text', 'textMuted', 'textSoft', 'border', 'borderStrong', 'accent', 'accentContrast', 'ok', 'warn', 'danger', 'info', 'evClass', 'evExam', 'evAssignment', 'evAppointment', 'evWorkout', 'evPersonal', 'chartGrid'];
  for (const k of keys) {
    const v = tokensRaw[k];
    const value = typeof v === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|color-mix\([^;{}]{1,120}\))$/i.test(v.trim()) ? v.trim().slice(0, 120) : baseTokens[k];
    if (value) tokens[k] = value;
  }
  return {
    id, name,
    description: str(r.description, existing?.description ?? 'Tema próprio'),
    mode: oneOf(r.mode, ['light', 'dark', 'auto'] as const, existing?.mode ?? 'light'),
    tokens,
    style: sanitizeThemeStyle(r.style, existing?.style ?? BASE_STYLE),
    custom: existing?.custom ?? true,
    available: existing?.available,
  };
}

export function parseCustomization(raw: string | undefined | null, legacy: Record<string, string | undefined> = {}): Customization {
  const d = defaultCustomization();
  // Compatibilidade: parte dos defaults vem das configurações antigas.
  if (isHexColor(legacy.accent_color)) d.appearance.accentColor = normalizeAccent(legacy.accent_color);
  else if (legacy.accent_color) d.appearance.accentColor = normalizeAccent(legacy.accent_color);
  d.appearance.density = legacy.ui_density === 'compact' ? 'compact' : 'comfortable';
  d.appearance.background = oneOf(legacy.ui_bg, ['aurora', 'plain', 'grid'] as const, 'aurora');
  d.appearance.uiStyle = legacy.ui_style === 'calm' ? 'calm' : 'aurora';
  if (legacy.assistant_name) d.assistant.name = legacy.assistant_name.trim().slice(0, 24);
  try {
    const hidden = legacy.nav_hidden ? JSON.parse(legacy.nav_hidden) : [];
    if (Array.isArray(hidden)) d.navigation.hidden = hidden.filter((x): x is string => typeof x === 'string');
  } catch { /* ignora legado inválido */ }
  try {
    const dl = legacy.dash_layout ? JSON.parse(legacy.dash_layout) : null;
    if (dl && typeof dl === 'object') d.panels[0] = mergePanel(d.panels[0]!, { name: d.panels[0]!.name, order: dl.order, hidden: dl.hidden });
  } catch { /* ignora legado inválido */ }
  if (!raw) return d;

  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return d; }
  if (!parsed || typeof parsed !== 'object') return d;
  const r = parsed as Record<string, unknown>;
  if (!Array.isArray(r.panels) && !r.appearance && !r.assistant && !r.profiles) return d;

  // Temas próprios
  if (Array.isArray(r.customThemes)) {
    const seen = new Set<string>();
    for (const t of r.customThemes.slice(0, 40)) {
      const clean = sanitizeTheme({ ...(t as object), custom: true });
      if (clean && !BUILTIN_THEMES.some((b) => b.id === clean.id) && !seen.has(clean.id)) { seen.add(clean.id); d.customThemes.push(clean); }
    }
  }
  if (typeof r.activeThemeId === 'string' && THEME_IDS(d).includes(r.activeThemeId)) d.activeThemeId = r.activeThemeId;
  if (Array.isArray(r.favoriteThemes)) d.favoriteThemes = [...new Set(r.favoriteThemes.filter((x): x is string => typeof x === 'string').filter((x) => THEME_IDS(d).includes(x)))];

  // Aparência
  const a = (r.appearance && typeof r.appearance === 'object' ? r.appearance : {}) as Record<string, unknown>;
  const ap = d.appearance;
  if (isHexColor(a.accentColor)) ap.accentColor = normalizeAccent(String(a.accentColor));
  ap.palettes = typeof a.palettes === 'string' && PALETTES.some((p) => p.id === a.palettes) ? a.palettes : null;
  ap.density = oneOf(a.density, ['comfortable', 'compact'] as const, ap.density);
  ap.fontSize = oneOf(a.fontSize, ['small', 'normal', 'large', 'xlarge'] as const, ap.fontSize);
  ap.background = oneOf(a.background, ['aurora', 'plain', 'grid'] as const, ap.background);
  ap.uiStyle = oneOf(a.uiStyle, ['aurora', 'calm'] as const, ap.uiStyle);
  ap.cornerRadius = typeof a.cornerRadius === 'number' && Number.isFinite(a.cornerRadius) ? clamp(a.cornerRadius, 0, 28) : ap.cornerRadius;
  ap.shadow = oneOf(a.shadow, ['none', 'soft', 'strong'] as const, ap.shadow);
  ap.borders = oneOf(a.borders, ['subtle', 'normal', 'strong'] as const, ap.borders);
  ap.font = oneOf(a.font, ['inter', 'rounded', 'serif', 'mono', 'humanist'] as const, ap.font);
  if (isHexColor(a.secondaryColor)) ap.secondaryColor = normalizeAccent(String(a.secondaryColor));
  ap.cardStyle = oneOf(a.cardStyle, ['soft', 'flat', 'glass', 'outline', 'sharp'] as const, ap.cardStyle);
  ap.surfaceOpacity = typeof a.surfaceOpacity === 'number' && Number.isFinite(a.surfaceOpacity) ? Math.min(1, Math.max(0.6, a.surfaceOpacity)) : ap.surfaceOpacity;
  ap.overrideThemeStyle = bool(a.overrideThemeStyle, ap.overrideThemeStyle);
  ap.animSpeed = oneOf(a.animSpeed, ['off', 'slow', 'normal', 'fast'] as const, ap.animSpeed);

  // Painéis
  if (Array.isArray(r.panels)) {
    const panels: DashboardPanel[] = [];
    for (const p of r.panels.slice(0, 20)) {
      if (!p || typeof p !== 'object') continue;
      const pr = p as Record<string, unknown>;
      const id = /^[a-z0-9_-]{2,40}$/i.test(String(pr.id ?? '')) ? String(pr.id) : '';
      if (!id || panels.some((x) => x.id === id)) continue;
      panels.push(mergePanel({ id, name: str(pr.name, 'Painel', 40), order: [...DASH_WIDGET_IDS], hidden: [] }, pr));
    }
    if (panels.length > 0) d.panels = panels;
  }
  if (typeof r.activePanelId === 'string' && d.panels.some((p) => p.id === r.activePanelId)) d.activePanelId = r.activePanelId;
  else d.activePanelId = d.panels[0]!.id;
  if (Array.isArray(r.panelTemplates)) {
    d.panelTemplates = r.panelTemplates.slice(0, 20).flatMap((t) => {
      if (!t || typeof t !== 'object') return [];
      const tr = t as Record<string, unknown>;
      const id = str(tr.id, '', 60); const name = typeof tr.name === 'string' ? tr.name.trim().slice(0, 40) : '';
      if (!id || !name) return [];
      const mp = mergePanel({ id: 'x', name, order: [...DASH_WIDGET_IDS], hidden: [] }, tr);
      return [{ id, name, order: mp.order, hidden: mp.hidden }];
    });
  }

  // Perfis
  if (Array.isArray(r.profiles) && r.profiles.length > 0) {
    const profiles: AppProfile[] = [];
    for (const p of r.profiles.slice(0, 20)) {
      if (!p || typeof p !== 'object') continue;
      const pr = p as Record<string, unknown>;
      const id = /^[a-z0-9_-]{2,40}$/i.test(String(pr.id ?? '')) ? String(pr.id) : '';
      if (!id || profiles.some((x) => x.id === id)) continue;
      const base = d.profiles.find((x) => x.id === id) ?? { ...DEFAULT_PROFILES[DEFAULT_PROFILES.length - 1]!, id, name: 'Personalizado' };
      const n = (pr.notifications && typeof pr.notifications === 'object' ? pr.notifications : {}) as Record<string, unknown>;
      const catsRaw = Array.isArray(n.categories) ? n.categories : base.notifications.categories;
      const cats = catsRaw.filter((c): c is NotificationCategory => typeof c === 'string' && c in NOTIFICATION_CATEGORY_LABELS);
      profiles.push({
        id, name: str(pr.name, base.name, 40),
        panelId: typeof pr.panelId === 'string' ? pr.panelId : base.panelId,
        favoriteModules: Array.isArray(pr.favoriteModules) ? pr.favoriteModules.filter((m): m is string => typeof m === 'string' && m in MODULE_LABELS).slice(0, 12) : [...base.favoriteModules],
        priorityFocus: oneOf(pr.priorityFocus, ['equilibrio', 'estudos', 'trabalho', 'pessoal'] as const, base.priorityFocus),
        activeStart: timeStr(pr.activeStart, base.activeStart), activeEnd: timeStr(pr.activeEnd, base.activeEnd),
        notifications: {
          categories: cats, quietStart: timeStr(n.quietStart, base.notifications.quietStart), quietEnd: timeStr(n.quietEnd, base.notifications.quietEnd),
          priority: oneOf(n.priority, ['alta', 'normal', 'baixa'] as const, base.notifications.priority),
        },
        assistantTone: oneOf(pr.assistantTone, ['direto', 'acolhedor', 'motivador', 'neutro'] as const, base.assistantTone),
        assistantProactivity: oneOf(pr.assistantProactivity, ['baixa', 'media', 'alta'] as const, base.assistantProactivity),
        builtin: base.builtin === true,
      });
    }
    if (profiles.length > 0) d.profiles = profiles;
  }
  d.activeProfileId = typeof r.activeProfileId === 'string' && d.profiles.some((p) => p.id === r.activeProfileId) ? r.activeProfileId : d.profiles[0]!.id;

  // Módulos
  const m = (r.modules && typeof r.modules === 'object' ? r.modules : {}) as Record<string, Record<string, unknown>>;
  const dm = d.modules;
  const mm = (k: keyof ModulePrefs) => (m[k] && typeof m[k] === 'object' ? m[k]! : {});
  dm.agenda = {
    defaultView: oneOf(mm('agenda').defaultView, ['day', 'week'] as const, dm.agenda.defaultView),
    showWeekend: bool(mm('agenda').showWeekend, dm.agenda.showWeekend),
    dayStart: timeStr(mm('agenda').dayStart, dm.agenda.dayStart),
    colors: oneOf(mm('agenda').colors, ['theme', 'classic', 'vivid'] as const, dm.agenda.colors),
  };
  dm.tasks = {
    defaultFilter: oneOf(mm('tasks').defaultFilter, ['all', 'today', 'pending', 'completed', 'overdue'] as const, dm.tasks.defaultFilter),
    sortBy: oneOf(mm('tasks').sortBy, ['smart', 'due', 'priority', 'title'] as const, dm.tasks.sortBy),
    showEstimated: bool(mm('tasks').showEstimated, dm.tasks.showEstimated),
    showCategory: bool(mm('tasks').showCategory, dm.tasks.showCategory),
  };
  dm.habits = {
    defaultView: oneOf(mm('habits').defaultView, ['list', 'compact'] as const, dm.habits.defaultView),
    defaultGoal: typeof mm('habits').defaultGoal === 'number' ? clamp(mm('habits').defaultGoal as number, 1, 20) : dm.habits.defaultGoal,
    showStreak: bool(mm('habits').showStreak, dm.habits.showStreak),
  };
  dm.studies = {
    period: oneOf(mm('studies').period, ['bimestre', 'trimestre', 'semestre'] as const, dm.studies.period),
    minGrade: typeof mm('studies').minGrade === 'number' ? clamp(mm('studies').minGrade as number, 0, 10) : dm.studies.minGrade,
    minAttendance: typeof mm('studies').minAttendance === 'number' ? clamp(mm('studies').minAttendance as number, 0, 100) : dm.studies.minAttendance,
  };
  dm.finance = {
    currency: oneOf(mm('finance').currency, ['BRL', 'USD', 'EUR'] as const, dm.finance.currency),
    reportPeriod: oneOf(mm('finance').reportPeriod, ['month', 'quarter', 'year'] as const, dm.finance.reportPeriod),
    showBudgetAlerts: bool(mm('finance').showBudgetAlerts, dm.finance.showBudgetAlerts),
  };

  // Assistente
  const as = (r.assistant && typeof r.assistant === 'object' ? r.assistant : {}) as Record<string, unknown>;
  const da = d.assistant;
  da.name = typeof as.name === 'string' ? as.name.trim().slice(0, 24) : da.name;
  da.avatar = typeof as.avatar === 'string' && ['sparkles', ...AVATAR_KEYS].includes(as.avatar) ? as.avatar : da.avatar;
  da.tone = oneOf(as.tone, ['direto', 'acolhedor', 'motivador', 'neutro'] as const, da.tone);
  da.responseSize = oneOf(as.responseSize, ['curta', 'media', 'detalhada'] as const, da.responseSize);
  da.proactivity = oneOf(as.proactivity, ['baixa', 'media', 'alta'] as const, da.proactivity);
  da.suggestions = bool(as.suggestions, da.suggestions);
  da.requireConfirmation = bool(as.requireConfirmation, da.requireConfirmation);
  if (as.permissions && typeof as.permissions === 'object') {
    for (const k of MODULE_IDS) {
      const v = (as.permissions as Record<string, unknown>)[k];
      da.permissions[k] = bool(v, da.permissions[k] ?? true);
    }
  }
  if (Array.isArray(as.commands)) {
    da.commands = as.commands.slice(0, 20).flatMap((c) => {
      if (!c || typeof c !== 'object') return [];
      const cr = c as Record<string, unknown>;
      const trigger = typeof cr.trigger === 'string' ? cr.trigger.trim().slice(0, 40) : '';
      const expansion = typeof cr.expansion === 'string' ? cr.expansion.trim().slice(0, 300) : '';
      return trigger && expansion ? [{ trigger, expansion }] : [];
    });
  }

  // Notificações
  const n = (r.notifications && typeof r.notifications === 'object' ? r.notifications : {}) as Record<string, unknown>;
  const dn = d.notifications;
  dn.enabled = bool(n.enabled, dn.enabled);
  if (n.categories && typeof n.categories === 'object') {
    for (const k of Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]) dn.categories[k] = bool((n.categories as Record<string, unknown>)[k], dn.categories[k]);
  }
  dn.leadMinutes = typeof n.leadMinutes === 'number' ? clamp(n.leadMinutes, 0, 240) : dn.leadMinutes;
  dn.quietStart = timeStr(n.quietStart, dn.quietStart);
  dn.quietEnd = timeStr(n.quietEnd, dn.quietEnd);
  dn.repeatEveryMin = typeof n.repeatEveryMin === 'number' ? clamp(n.repeatEveryMin, 0, 180) : dn.repeatEveryMin;
  dn.priority = oneOf(n.priority, ['alta', 'normal', 'baixa'] as const, dn.priority);
  dn.sound = bool(n.sound, dn.sound);
  dn.vibration = bool(n.vibration, dn.vibration);

  // Navegação / comportamento
  const nav = (r.navigation && typeof r.navigation === 'object' ? r.navigation : {}) as Record<string, unknown>;
  if (Array.isArray(nav.hidden)) d.navigation.hidden = [...new Set(nav.hidden.filter((x): x is string => typeof x === 'string' && x.startsWith('/')))];
  if (Array.isArray(nav.collapsedSections)) d.navigation.collapsedSections = nav.collapsedSections.filter((x): x is string => typeof x === 'string').slice(0, 10);
  const beh = (r.behavior && typeof r.behavior === 'object' ? r.behavior : {}) as Record<string, unknown>;
  d.behavior.defaultLanding = typeof beh.defaultLanding === 'string' && ['/', '/tarefas', '/agenda', '/planejamento', '/estudos'].includes(beh.defaultLanding) ? beh.defaultLanding : '/';
  d.behavior.weekStartsMonday = bool(beh.weekStartsMonday, d.behavior.weekStartsMonday);
  d.behavior.reduceMotion = bool(beh.reduceMotion, d.behavior.reduceMotion);
  return d;
}

function THEME_IDS(c: Customization): string[] {
  return [...BUILTIN_THEMES.map((t) => t.id), ...c.customThemes.map((t) => t.id)];
}

function mergePanel(base: DashboardPanel, raw: Record<string, unknown>): DashboardPanel {
  const valid = (x: unknown): x is string => typeof x === 'string' && (DASH_WIDGET_IDS as readonly string[]).includes(x);
  const orderRaw = Array.isArray(raw.order) ? raw.order.filter(valid) : [];
  const order = [...new Set([...orderRaw, ...DASH_WIDGET_IDS])];
  const hidden = Array.isArray(raw.hidden) ? [...new Set(raw.hidden.filter(valid))] : [];
  const sizes: Record<string, 'normal' | 'wide'> = {};
  if (raw.sizes && typeof raw.sizes === 'object') {
    for (const [k, v] of Object.entries(raw.sizes as Record<string, unknown>)) {
      if (valid(k) && (v === 'normal' || v === 'wide')) sizes[k] = v;
    }
  }
  return { id: base.id, name: base.name, order, hidden, sizes };
}

export function serializeCustomization(c: Customization): string {
  return JSON.stringify(c);
}

/* ============================ Temas: helpers ============================ */

export function makeCustomTheme(input: Partial<ThemeDef> & { name: string }): ThemeDef {
  const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return sanitizeTheme({
    id, name: input.name, description: input.description ?? 'Tema próprio', mode: input.mode ?? 'light',
    tokens: input.tokens ?? { bg: '#f7f7fb', elev: '#ffffff', muted: '#ececf5', subtle: '#fafaff', text: '#1c1c28', textMuted: '#5a5a70', border: 'rgba(28,28,40,0.12)' },
    style: input.style ?? {}, custom: true,
  })!;
}

export function importThemesFromJSON(raw: string, existing: ThemeDef[] = []): { themes: ThemeDef[]; error?: string } {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { themes: [], error: 'Arquivo não é um JSON válido.' }; }
  const list: unknown[] = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' && Array.isArray((parsed as { themes?: unknown[] }).themes) ? (parsed as { themes: unknown[] }).themes : [parsed]);
  if (list.length === 0) return { themes: [], error: 'Nenhum tema encontrado no arquivo.' };
  const themes: ThemeDef[] = [];
  for (const item of list.slice(0, 30)) {
    const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const clean = sanitizeTheme({ ...r, id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, custom: true });
    if (clean && !existing.some((e) => e.name === clean.name)) themes.push(clean);
  }
  if (themes.length === 0) return { themes: [], error: 'Os temas do arquivo são inválidos ou já estão instalados.' };
  return { themes };
}

export function exportThemesJSON(themes: ThemeDef[]): string {
  return JSON.stringify({ format: 'central-rotina-themes', version: 1, exportedAt: new Date().toISOString(), themes }, null, 2);
}

/* ============================ Sugestões de perfil ======================= */

/**
 * Sugere um perfil com base no dia/horário e no nome/uso do perfil.
 * Nunca aplica sozinho: a UI mostra "Sugestão" e só troca com aprovação.
 */
export function suggestProfile(c: Customization, date = new Date()): { profileId: string; reason: string } | null {
  if (c.activeProfileId === 'provas') return null;
  const month = date.getMonth(); // 0 = jan
  const day = date.getDay();
  const hour = date.getHours();
  const has = (id: string) => c.profiles.some((p) => p.id === id);
  // Férias escolares no Brasil: dezembro/janeiro e julho.
  if ([11, 0, 6].includes(month) && has('ferias') && c.activeProfileId !== 'ferias') {
    return { profileId: 'ferias', reason: 'Mês de férias escolares, talvez você prefira um painel mais leve.' };
  }
  if (day >= 1 && day <= 5 && hour >= 8 && hour < 18 && has('trabalho') && c.activeProfileId === 'pessoal') {
    return { profileId: 'trabalho', reason: 'Horário comercial em dia de semana.' };
  }
  if (day >= 1 && day <= 5 && (hour < 8 || hour >= 19) && has('letivo') && c.activeProfileId === 'ferias') {
    return { profileId: 'letivo', reason: 'Voltou a rotina de dias úteis.' };
  }
  return null;
}

/** Aplica um perfil à customização (troca manual ou aceite de sugestão). */
export function applyProfile(c: Customization, profileId: string): Customization {
  const profile = c.profiles.find((p) => p.id === profileId);
  if (!profile) return c;
  const next: Customization = JSON.parse(JSON.stringify(c));
  next.activeProfileId = profile.id;
  const panel = next.panels.find((p) => p.id === profile.panelId) ?? next.panels[0];
  if (panel) {
    next.activePanelId = panel.id;
    next.panels = next.panels.map((p) => (p.id === panel.id ? { ...p, hidden: [...new Set([...p.hidden, ...panel.hidden])] } : p));
  }
  next.assistant.tone = profile.assistantTone;
  next.assistant.proactivity = profile.assistantProactivity;
  next.notifications.quietStart = profile.notifications.quietStart;
  next.notifications.quietEnd = profile.notifications.quietEnd;
  next.notifications.priority = profile.notifications.priority;
  next.notifications.categories = allCategories(false);
  for (const cat of profile.notifications.categories) next.notifications.categories[cat] = true;
  return next;
}

/** Layout do painel ativo no formato que o Dashboard já usa (dash_layout). */
export function panelToDashLayout(c: Customization): { order: string[]; hidden: string[] } {
  const panel = c.panels.find((p) => p.id === c.activePanelId) ?? c.panels[0];
  return panel ? { order: [...panel.order], hidden: [...panel.hidden] } : { order: [...DASH_WIDGET_IDS], hidden: [] };
}

/* ============================ Aplicação visual ========================== */

const FONT_STACKS: Record<FontKey, string> = {
  inter: "'Inter Variable', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  rounded: "'Nunito', 'Varela Round', 'Quicksand', ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, sans-serif",
  serif: "'Lora', Georgia, 'Times New Roman', Cambria, 'Noto Serif', serif",
  humanist: "'Segoe UI', 'Noto Sans', 'Open Sans', Verdana, system-ui, sans-serif",
  mono: "'JetBrains Mono', 'Cascadia Code', Consolas, 'SFMono-Regular', ui-monospace, monospace",
};

const FONT_SIZES: Record<FontSize, string> = { small: '14.5px', normal: '16px', large: '17.5px', xlarge: '19px' };

const TOKEN_VARS: Array<[keyof ThemeTokens, string]> = [
  ['bg', '--bg'], ['elev', '--bg-elev'], ['elev2', '--bg-elev-2'], ['muted', '--bg-muted'], ['subtle', '--bg-subtle'], ['inset', '--bg-inset'],
  ['text', '--text'], ['textMuted', '--text-muted'], ['textSoft', '--text-soft'], ['border', '--border'], ['borderStrong', '--border-strong'],
  ['accentContrast', '--accent-contrast'], ['ok', '--ok'], ['warn', '--warn'], ['danger', '--danger'], ['info', '--info'],
  ['evClass', '--ev-class'], ['evExam', '--ev-exam'], ['evAssignment', '--ev-assignment'], ['evAppointment', '--ev-appointment'], ['evWorkout', '--ev-workout'], ['evPersonal', '--ev-personal'], ['chartGrid', '--chart-grid'],
];
const DERIVED_VARS = [
  '--bg-elev-2', '--bg-muted', '--bg-subtle', '--bg-inset', '--text-soft', '--border', '--border-strong', '--ok', '--warn', '--danger', '--info',
  '--ev-class', '--ev-exam', '--ev-assignment', '--ev-appointment', '--ev-workout', '--ev-personal', '--chart-grid', '--glass-bg', '--glass-border', '--glass-shadow', '--hero-grad', '--ring-track',
  '--radius-card', '--radius-btn', '--radius-input', '--radius-modal', '--font-app', '--font-heading', '--shadow-xs', '--shadow', '--shadow-lg',
  '--card-bg', '--card-border', '--card-shadow', '--card-blur', '--card-saturation', '--page-bg', '--page-wallpaper', '--page-gradient', '--input-bg', '--motion-speed', '--icon-stroke', '--accent-2',
];
const clearBaseVars = ['--bg', '--bg-elev', '--bg-elev-2', '--bg-muted', '--bg-subtle', '--bg-inset', '--text', '--text-muted', '--text-soft', '--border', '--border-strong', '--accent-contrast', '--ok', '--warn', '--danger', '--info', '--ev-class', '--ev-exam', '--ev-assignment', '--ev-appointment', '--ev-workout', '--ev-personal', '--chart-grid'];

/** CSS custom properties de um tema (também usado na prévia isolada). */
export function themeCssVars(theme: ThemeDef, c?: Customization): Record<string, string> {
  const accent = ((c?.appearance.overrideThemeStyle && c ? c.appearance.accentColor : undefined) ?? theme.tokens.accent ?? c?.appearance.accentColor ?? ACCENTS[0]!.hex);
  const vars: Record<string, string> = {};
  const hasTokens = Object.keys(theme.tokens).length > 0;
  if (hasTokens) {
    for (const [key, cssVar] of TOKEN_VARS) {
      const v = theme.tokens[key];
      if (v && key !== 'accentContrast') vars[cssVar] = v;
    }
    const bg = theme.tokens.bg ?? '#ffffff';
    const elev = theme.tokens.elev ?? bg;
    const text = theme.tokens.text ?? '#111111';
    vars['--bg-elev-2'] = theme.tokens.elev2 ?? elev;
    vars['--bg-muted'] = theme.tokens.muted ?? `color-mix(in srgb, ${text} 7%, ${bg})`;
    vars['--bg-subtle'] = theme.tokens.subtle ?? `color-mix(in srgb, ${text} 3%, ${bg})`;
    vars['--bg-inset'] = theme.tokens.inset ?? `color-mix(in srgb, ${text} 9%, ${bg})`;
    vars['--text-soft'] = theme.tokens.textSoft ?? theme.tokens.textMuted ?? text;
    vars['--border'] = theme.tokens.border ?? `color-mix(in srgb, ${text} 11%, transparent)`;
    vars['--border-strong'] = theme.tokens.borderStrong ?? `color-mix(in srgb, ${text} 20%, transparent)`;
    const dark = theme.mode === 'dark';
    vars['--ok'] = theme.tokens.ok ?? (dark ? '#74d3ae' : '#1f8a67');
    vars['--warn'] = theme.tokens.warn ?? (dark ? '#e0b15e' : '#a26612');
    vars['--danger'] = theme.tokens.danger ?? (dark ? '#f08a8a' : '#c04545');
    vars['--info'] = theme.tokens.info ?? (dark ? '#8cb2f5' : '#3367c2');
    vars['--ev-class'] = theme.tokens.evClass ?? (dark ? '#7aa2f7' : '#4c7bd9');
    vars['--ev-exam'] = theme.tokens.evExam ?? vars['--danger']!;
    vars['--ev-assignment'] = theme.tokens.evAssignment ?? vars['--warn']!;
    vars['--ev-appointment'] = theme.tokens.evAppointment ?? accent;
    vars['--ev-workout'] = theme.tokens.evWorkout ?? (dark ? '#b79cf5' : '#7c5cc4');
    vars['--ev-personal'] = theme.tokens.evPersonal ?? (dark ? '#8d98a6' : '#7b8694');
    vars['--chart-grid'] = theme.tokens.chartGrid ?? vars['--border']!;
    vars['--accent-contrast'] = theme.tokens.accentContrast ?? pickContrast(accent);
    vars['--glass-bg'] = `color-mix(in srgb, ${elev} 78%, transparent)`;
    vars['--glass-border'] = vars['--border']!;
    // Superfície sólida: a identidade vem da cor de destaque, não de um gradiente decorativo.
    vars['--hero-grad'] = elev;
    vars['--ring-track'] = vars['--border']!;
  }
  const s = theme.style;
  const a = c?.appearance;
  const override = !!a?.overrideThemeStyle && c !== undefined;
  const radius = override ? a!.cornerRadius : s.radius;
  const shadow = override ? a!.shadow : s.shadow;
  const font = override ? a!.font : s.font;
  const cards = override ? (a!.cardStyle ?? s.cards) : s.cards;
  const anim = c?.behavior.reduceMotion ? 'off' : override && a!.animSpeed !== 'normal' ? a!.animSpeed : s.anim;
  const glass = cards === 'glass' || (hasTokens && s.blur > 0 && s.transparency < 0.8);
  const blurPx = cards === 'glass' ? Math.max(10, s.blur) : s.blur;
  const elev = theme.tokens.elev ?? 'var(--bg-elev)';
  const radiusPx = cards === 'sharp' ? Math.min(radius, 8) : radius;
  vars['--radius-card'] = `${radiusPx}px`;
  vars['--radius-btn'] = `${s.buttons === 'pill' ? 999 : Math.max(0, Math.min(radiusPx, 16))}px`;
  vars['--radius-input'] = `${Math.max(0, Math.min(radiusPx, 14))}px`;
  vars['--radius-modal'] = `${Math.max(0, Math.min(radiusPx + 2, 26))}px`;
  vars['--font-app'] = FONT_STACKS[font];
  vars['--font-heading'] = FONT_STACKS[s.headingFont ?? font];
  vars['--motion-speed'] = anim === 'off' ? '0' : anim === 'slow' ? '1.35' : anim === 'fast' ? '0.7' : '1';
  vars['--icon-stroke'] = s.icons === 'bold' ? '2.25' : s.icons === 'soft' ? '1.7' : '2';
  const shadowSoft = '0 1px 2px rgba(0,0,0,0.05), 0 8px 24px -12px rgba(0,0,0,0.14)';
  const shadowStrong = '0 2px 4px rgba(0,0,0,0.08), 0 22px 46px -18px rgba(0,0,0,0.34)';
  vars['--shadow-xs'] = shadow === 'none' ? 'none' : '0 1px 2px rgba(0,0,0,0.06)';
  vars['--shadow'] = shadow === 'none' ? 'none' : shadow === 'strong' ? shadowStrong : shadowSoft;
  vars['--shadow-lg'] = shadow === 'none' ? 'none' : shadow === 'strong' ? '0 30px 70px -24px rgba(0,0,0,0.5)' : '0 2px 4px rgba(0,0,0,0.05), 0 24px 48px -20px rgba(0,0,0,0.24)';
  // Cartões
  if (cards === 'flat') { vars['--card-bg'] = elev; vars['--card-shadow'] = 'none'; vars['--card-border'] = theme.tokens.border ?? 'var(--border)'; }
  else if (cards === 'outline') { vars['--card-bg'] = elev; vars['--card-shadow'] = 'none'; vars['--card-border'] = theme.tokens.borderStrong ?? 'var(--border-strong)'; }
  else if (cards === 'sharp') { vars['--card-bg'] = elev; vars['--card-shadow'] = shadow === 'none' ? 'none' : shadowSoft; }
  else if (cards === 'glass') {
    vars['--card-bg'] = `color-mix(in srgb, ${theme.tokens.elev && !theme.tokens.elev.startsWith('rgba') ? theme.tokens.elev : elev} ${Math.round(s.transparency * 100)}%, transparent)`;
    vars['--card-border'] = theme.tokens.borderStrong ?? 'var(--border)';
    vars['--card-shadow'] = shadow === 'none' ? 'none' : shadowStrong;
  }
  if (glass && blurPx > 0) {
    vars['--card-blur'] = `blur(${Math.max(0, Math.min(24, blurPx))}px)`;
    vars['--card-saturation'] = '140%';
  }
  if (override && a!.surfaceOpacity < 1) {
    const base = vars['--card-bg'] ?? elev;
    vars['--card-bg'] = `color-mix(in srgb, ${base} ${Math.round(a!.surfaceOpacity * 100)}%, transparent)`;
  }
  vars['--accent-2'] = override ? (a!.secondaryColor || '#3b6ea5') : (theme.tokens.info ?? a?.secondaryColor ?? '#3b6ea5');
  vars['--page-bg'] = theme.tokens.bg ?? 'var(--bg)';
  vars['--page-gradient'] = s.gradient && s.gradient !== 'aurora' ? s.gradient : 'none';
  vars['--page-wallpaper'] = s.wallpaper ? `url("${s.wallpaper}")` : 'none';
  return vars;
}

/** Razão de contraste WCAG entre duas cores HEX (null se alguma não for HEX). */
export function contrastRatio(hexA: string, hexB: string): number | null {
  if (!isHexColor(hexA) || !isHexColor(hexB)) return null;
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = lum(hexA);
  const b = lum(hexB);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** Aviso amigável quando o destaque fica fraco sobre o fundo do tema (não bloqueia). */
export function accentContrastHint(accent: string, background: string): string | null {
  const ratio = contrastRatio(accent, background);
  if (ratio === null || ratio >= 3) return null;
  return `Contraste ${ratio.toFixed(1)}:1 entre o destaque e o fundo — prefira um tom mais escuro/claro para textos e links ficarem legíveis (recomendado ≥ 3:1).`;
}

function pickContrast(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#ffffff';
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.5 ? '#10161a' : '#ffffff';
}

/** Variáveis calculadas para a prévia isolada de um tema (sem aplicar no app). */
export function previewStyleVars(theme: ThemeDef, c?: Customization): Record<string, string> {
  const vars = themeCssVars(theme, c);
  const accent = ((c?.appearance.overrideThemeStyle && c ? c.appearance.accentColor : undefined) ?? theme.tokens.accent ?? c?.appearance.accentColor ?? ACCENTS[0]!.hex);
  vars['--accent'] = accent;
  vars['--accent-hover'] = `color-mix(in srgb, ${accent} 84%, #000)`;
  vars['--accent-muted'] = `color-mix(in srgb, ${accent} 15%, ${theme.tokens.elev && !theme.tokens.elev.startsWith('rgba') ? theme.tokens.elev : '#ffffff'})`;
  vars['--accent-soft'] = `color-mix(in srgb, ${accent} 11%, transparent)`;
  vars['--ring'] = `0 0 0 4px color-mix(in srgb, ${accent} 22%, transparent)`;
  return vars;
}

/** Aplica tema + personalização no documento (variáveis CSS e data-*). */
export function applyCustomization(c: Customization): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = THEME_BY_ID(c.activeThemeId, c.customThemes);
  const a = c.appearance;
  const vars = themeCssVars(theme, c);
  for (const v of clearBaseVars) root.style.removeProperty(v);
  for (const v of DERIVED_VARS) root.style.removeProperty(v);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  const accent = (a.overrideThemeStyle ? a.accentColor : undefined) ?? theme.tokens.accent ?? a.accentColor;
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-hover', `color-mix(in srgb, ${accent} 84%, #000)`);
  root.style.setProperty('--accent-muted', `color-mix(in srgb, ${accent} 15%, var(--bg-elev))`);
  root.style.setProperty('--accent-soft', `color-mix(in srgb, ${accent} 11%, transparent)`);
  root.style.setProperty('--ring', `0 0 0 4px color-mix(in srgb, ${accent} 22%, transparent)`);
  root.style.setProperty('--accent-contrast', theme.tokens.accentContrast ?? pickContrast(accent));
  root.style.fontSize = FONT_SIZES[a.fontSize];
  root.style.colorScheme = theme.mode === 'dark' ? 'dark' : theme.mode === 'light' ? 'light' : '';
  root.dataset.density = a.density;
  root.dataset.bg = a.background;
  root.dataset.style = a.uiStyle;
  root.dataset.theme = theme.id;
  root.dataset.themeMode = theme.mode;
  root.dataset.cards = theme.style.cards;
  root.dataset.buttons = theme.style.buttons;
  root.dataset.icons = theme.style.icons;
  root.dataset.shadows = theme.style.shadow;
  root.dataset.borders = a.borders;
  root.dataset.anim = c.behavior.reduceMotion ? 'off' : (a.overrideThemeStyle && a.animSpeed !== 'normal' ? a.animSpeed : theme.style.anim);
  root.dataset.font = a.overrideThemeStyle ? a.font : theme.style.font;
  root.dataset.hasGradient = (vars['--page-gradient'] !== 'none' || vars['--page-wallpaper'] !== 'none') ? 'true' : 'false';
}

/* ============================ Assistente: helpers ========================= */

/**
 * Resolve comando personalizado: se a frase começa com o gatilho, troca pelo
 * texto expandido (ex.: "foco" → "concluir estudar matemática").
 */
export function expandCustomCommand(text: string, commands: AssistantPrefs['commands']): { text: string; used?: string } {
  const clean = text.trim();
  const low = clean.toLowerCase();
  for (const cmd of commands) {
    const trigger = cmd.trigger.trim().toLowerCase();
    if (!trigger) continue;
    if (low === trigger) return { text: cmd.expansion, used: cmd.trigger };
    if (low.startsWith(`${trigger} `)) return { text: `${cmd.expansion} ${clean.slice(cmd.trigger.length).trim()}`.trim(), used: cmd.trigger };
  }
  return { text: clean };
}

/** Módulo do assistente responsável por uma ação sobre tarefa (para permissões). */
export function assistantPermissionForCategory(category: string | undefined): string {
  if (category === 'school' || category === 'study') return 'estudos';
  if (category === 'workout') return 'habitos';
  return 'tarefas';
}

/** Validações simples usadas pela UI antes de salvar. */
export function validateCustomization(c: Customization): string[] {
  const errors: string[] = [];
  if (!isHexColor(c.appearance.accentColor)) errors.push('A cor de destaque precisa estar no formato #RRGGBB.');
  if (!isHexColor(c.appearance.secondaryColor)) errors.push('A cor secundária precisa estar no formato #RRGGBB.');
  if (c.appearance.surfaceOpacity < 0.6 || c.appearance.surfaceOpacity > 1) errors.push('A opacidade das superfícies deve ficar entre 60% e 100%.');
  if (!THEME_BY_ID(c.activeThemeId, c.customThemes)) errors.push('Tema ativo inválido.');
  if (c.panels.length === 0) errors.push('Mantenha pelo menos um painel.');
  if (!c.panels.some((p) => p.id === c.activePanelId)) errors.push('Painel ativo inválido.');
  const panel = c.panels.find((p) => p.id === c.activePanelId);
  if (panel && panel.hidden.length >= DASH_WIDGET_IDS.length) errors.push('Deixe pelo menos um widget visível no painel.');
  if (c.appearance.cornerRadius < 0 || c.appearance.cornerRadius > 28) errors.push('Arredondamento deve ficar entre 0 e 28.');
  for (const cmd of c.assistant.commands) {
    if (!cmd.trigger.trim() || !cmd.expansion.trim()) errors.push('Comandos personalizados precisam de gatilho e ação.');
  }
  return [...new Set(errors)];
}
