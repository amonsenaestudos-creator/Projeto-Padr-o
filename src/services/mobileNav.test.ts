import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MOBILE_NAV, MOBILE_NAV_MAX, MOBILE_NAV_MIN, MOBILE_NAV_OPTIONS, moveMobileNav, parseMobileNav, serializeMobileNav, toggleMobileNav,
} from './mobileNav';
import { MENU_ITEMS } from '@/config/navItems';

describe('barra inferior configurável', () => {
  it('usa o padrão quando não há nada salvo ou está quebrado', () => {
    expect(parseMobileNav(undefined)).toEqual(DEFAULT_MOBILE_NAV);
    expect(parseMobileNav('{oops')).toEqual(DEFAULT_MOBILE_NAV);
    expect(parseMobileNav(JSON.stringify(['/x', 3]))).toEqual(DEFAULT_MOBILE_NAV);
  });

  it('descarta repetidos e desconhecidos', () => {
    expect(parseMobileNav(JSON.stringify(['/', '/tarefas', '/tarefas', '/agenda']))).toEqual(['/', '/tarefas', '/agenda']);
  });

  it('respeita o mínimo e o máximo', () => {
    expect(parseMobileNav(JSON.stringify(['/', '/tarefas']))).toEqual(DEFAULT_MOBILE_NAV);
    expect(parseMobileNav(JSON.stringify(['/', '/tarefas', '/agenda', '/menu', '/habitos', '/estudos']))).toHaveLength(MOBILE_NAV_MAX);
  });

  it('adiciona e remove com limites', () => {
    const full = ['/', '/tarefas', '/agenda', '/menu', '/habitos'];
    expect(toggleMobileNav(full, '/estudos').error).toContain('até');
    const minimal = ['/', '/tarefas', '/agenda'];
    expect(toggleMobileNav(minimal, '/tarefas').error).toContain('pelo menos');
    expect(toggleMobileNav(minimal, '/menu').nav).toEqual(['/', '/tarefas', '/agenda', '/menu']);
  });

  it('todo atalho oferecido existe na navegação principal', () => {
    const known = new Set([...MENU_ITEMS.map((item) => item.to), '/menu']);
    for (const option of MOBILE_NAV_OPTIONS) {
      expect(known.has(option.key)).toBe(true);
    }
  });

  it('reordena e serializa', () => {
    expect(moveMobileNav(['/', '/tarefas', '/agenda'], '/agenda', -1)).toEqual(['/', '/agenda', '/tarefas']);
    expect(moveMobileNav(['/', '/tarefas'], '/tarefas', 1)).toEqual(['/', '/tarefas']);
    expect(parseMobileNav(serializeMobileNav(['/menu', '/', '/tarefas']))).toEqual(['/menu', '/', '/tarefas']);
  });

  it('garante o mínimo em qualquer operação de remoção', () => {
    const three = ['/', '/tarefas', '/agenda'];
    expect(toggleMobileNav(three, '/')).toEqual({ nav: three, error: `Deixe pelo menos ${MOBILE_NAV_MIN} atalhos na barra.` });
  });
});
