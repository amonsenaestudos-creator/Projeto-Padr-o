import { describe, expect, it } from 'vitest';
import { MENU_ITEMS, MENU_SECTIONS } from './navItems';

describe('MENU_ITEMS (fonte única da navegação)', () => {
  it('não repete rotas', () => {
    const routes = MENU_ITEMS.map((item) => item.to);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it('tem título, descrição e seção válida em todos os itens', () => {
    for (const item of MENU_ITEMS) {
      expect(item.to.startsWith('/')).toBe(true);
      expect(item.title.trim().length).toBeGreaterThan(0);
      expect(item.description.trim().length).toBeGreaterThan(0);
      expect(MENU_SECTIONS).toContain(item.section);
      expect(item.icon).toBeTruthy();
    }
  });

  it('mantém os módulos principais acessíveis pelo menu', () => {
    const routes = new Set(MENU_ITEMS.map((item) => item.to));
    for (const route of ['/', '/tarefas', '/agenda', '/planejamento', '/habitos', '/estudos', '/trabalhos', '/financas', '/diario', '/projetos', '/biblioteca', '/musica', '/configuracoes', '/ajuda']) {
      expect(routes.has(route)).toBe(true);
    }
  });

  it('não repete no menu os módulos que agora vivem dentro de Configurações', () => {
    const routes = new Set(MENU_ITEMS.map((item) => item.to));
    for (const old of ['/dados', '/meu-espaco', '/temas', '/personalizar']) expect(routes.has(old)).toBe(false);
  });
});
