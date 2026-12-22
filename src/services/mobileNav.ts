/**
 * Barra inferior do celular configurável.
 *
 * O FAB de captura rápida é fixo no centro (é o atalho mais usado e não deve
 * desaparecer). À esquerda e à direita entram de 3 a 5 módulos escolhidos.
 */

export interface MobileNavOption {
  key: string;
  label: string;
}

export const MOBILE_NAV_OPTIONS: MobileNavOption[] = [
  { key: '/', label: 'Início' },
  { key: '/tarefas', label: 'Tarefas' },
  { key: '/agenda', label: 'Agenda' },
  { key: '/habitos', label: 'Hábitos' },
  { key: '/estudos', label: 'Estudos' },
  { key: '/flashcards', label: 'Flashcards' },
  { key: '/financas', label: 'Finanças' },
  { key: '/projetos', label: 'Projetos' },
  { key: '/jogos', label: 'Jogos' },
  { key: '/musica', label: 'Música' },
  { key: '/biblioteca', label: 'Biblioteca' },
  { key: '/menu', label: 'Menu' },
];

export const DEFAULT_MOBILE_NAV = ['/', '/tarefas', '/agenda', '/menu'];
export const MOBILE_NAV_MIN = 3;
export const MOBILE_NAV_MAX = 5;
export const MOBILE_NAV_KEY = 'mobile_nav';

const VALID = new Set(MOBILE_NAV_OPTIONS.map((option) => option.key));

export function parseMobileNav(raw: string | undefined | null): string[] {
  if (!raw) return [...DEFAULT_MOBILE_NAV];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [...DEFAULT_MOBILE_NAV];
  }
  if (!Array.isArray(parsed)) return [...DEFAULT_MOBILE_NAV];
  const nav: string[] = [];
  for (const item of parsed) {
    if (typeof item === 'string' && VALID.has(item) && !nav.includes(item)) nav.push(item);
  }
  if (nav.length < MOBILE_NAV_MIN) return [...DEFAULT_MOBILE_NAV];
  return nav.slice(0, MOBILE_NAV_MAX);
}

export function serializeMobileNav(nav: string[]): string {
  return JSON.stringify(nav.filter((key, index) => VALID.has(key) && nav.indexOf(key) === index).slice(0, MOBILE_NAV_MAX));
}

export function toggleMobileNav(current: string[], key: string): { nav: string[]; error?: string } {
  if (!VALID.has(key)) return { nav: current, error: 'Atalho desconhecido.' };
  if (current.includes(key)) {
    if (current.length <= MOBILE_NAV_MIN) return { nav: current, error: `Deixe pelo menos ${MOBILE_NAV_MIN} atalhos na barra.` };
    return { nav: current.filter((item) => item !== key) };
  }
  if (current.length >= MOBILE_NAV_MAX) return { nav: current, error: `A barra cabe até ${MOBILE_NAV_MAX} atalhos. Remova um para adicionar outro.` };
  return { nav: [...current, key] };
}

export function moveMobileNav(current: string[], key: string, direction: -1 | 1): string[] {
  const index = current.indexOf(key);
  if (index < 0) return current;
  const target = index + direction;
  if (target < 0 || target >= current.length) return current;
  const next = [...current];
  const [item] = next.splice(index, 1);
  if (!item) return current;
  next.splice(target, 0, item);
  return next;
}

export function mobileNavLabel(key: string): string {
  return MOBILE_NAV_OPTIONS.find((option) => option.key === key)?.label ?? key;
}
