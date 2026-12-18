/** Preferências de menu: módulos ocultos ficam salvos em settings.nav_hidden (JSON de rotas). */
export function parseHiddenNav(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleHiddenNav(current: string[], to: string): string[] {
  return current.includes(to) ? current.filter((p) => p !== to) : [...current, to];
}

export type LifeMode = 'ferias' | 'letivo' | 'personalizado';

export const LIFE_MODE_LABEL: Record<LifeMode, string> = {
  ferias: 'Férias',
  letivo: 'Período letivo',
  personalizado: 'Personalizado',
};

export const LIFE_MODE_HINT: Record<LifeMode, string> = {
  ferias: 'Férias: priorize projetos, hábitos, saúde e lazer. A escola pode esperar.',
  letivo: 'Período letivo: estudos, trabalhos e rotina vêm primeiro.',
  personalizado: 'Modo personalizado: você decide o que aparece em destaque.',
};

export function parseLifeMode(raw: string | undefined): LifeMode {
  return raw === 'letivo' || raw === 'personalizado' ? raw : 'ferias';
}
