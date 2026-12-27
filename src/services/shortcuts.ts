/**
 * Catálogo de atalhos e sequência secreta do terminal retrô.
 * Fica separado dos componentes para poder ser testado e reutilizado
 * no diálogo de atalhos, na paleta de comandos e na ajuda.
 */

export interface ShortcutDef {
  keys: string[];
  label: string;
  group: ShortcutGroup;
}

export type ShortcutGroup = 'Global' | 'Ir para' | 'Anotações' | 'Extras';

export const SHORTCUT_GROUPS: ShortcutGroup[] = ['Global', 'Ir para', 'Anotações', 'Extras'];

export const SHORTCUTS: ShortcutDef[] = [
  { keys: ['Ctrl', 'K'], label: 'Abrir a busca global e a paleta de comandos', group: 'Global' },
  { keys: ['/'], label: 'Abrir a busca global', group: 'Global' },
  { keys: ['N'], label: 'Captura rápida', group: 'Global' },
  { keys: ['Ctrl', 'Shift', 'A'], label: 'Abrir o assistente (também pela barra de comando no topo)', group: 'Global' },
  { keys: ['?'], label: 'Mostrar esta lista de atalhos', group: 'Global' },
  { keys: ['F'], label: 'Entrar ou sair do modo foco (desktop)', group: 'Global' },
  { keys: ['P'], label: 'Abrir ou fechar o painel de trabalho (desktop, a partir de 1280 px)', group: 'Global' },
  { keys: ['Esc'], label: 'Fechar diálogos, folhas e menus', group: 'Global' },
  { keys: ['G', 'H'], label: 'Ir para Meu dia', group: 'Ir para' },
  { keys: ['G', 'T'], label: 'Ir para Tarefas', group: 'Ir para' },
  { keys: ['G', 'A'], label: 'Ir para Agenda', group: 'Ir para' },
  { keys: ['G', 'N'], label: 'Ir para Anotações', group: 'Ir para' },
  { keys: ['G', 'F'], label: 'Ir para Finanças', group: 'Ir para' },
  { keys: ['G', 'C'], label: 'Ir para Caixa de entrada', group: 'Ir para' },
  { keys: ['G', 'R'], label: 'Ir para Revisão', group: 'Ir para' },
  { keys: ['G', 'P'], label: 'Ir para Planejamento', group: 'Ir para' },
  { keys: ['G', 'M'], label: 'Ir para Mapas mentais', group: 'Ir para' },
  { keys: ['Ctrl', 'S'], label: 'Salvar a anotação em edição', group: 'Anotações' },
  { keys: ['Ctrl', 'B'], label: 'Negrito na seleção', group: 'Anotações' },
  { keys: ['Ctrl', 'I'], label: 'Itálico na seleção', group: 'Anotações' },
  { keys: ['Ctrl', 'E'], label: 'Código inline na seleção', group: 'Anotações' },
  { keys: ['[', '['], label: 'Autocompletar outra anotação (wikilink)', group: 'Anotações' },
  { keys: ['↑', '↑', '↓', '↓', '←', '→', '←', '→', 'B', 'A'], label: 'Algo antigo desperta…', group: 'Extras' },
];

/** Sequência do código Konami (nomes de tecla do navegador, em minúsculas). */
export const KONAMI_SEQUENCE = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'] as const;

/** Verifica se a sequência de teclas termina com o código Konami. */
export function isKonamiSequence(keys: string[]): boolean {
  if (keys.length < KONAMI_SEQUENCE.length) return false;
  const tail = keys.slice(-KONAMI_SEQUENCE.length).map((k) => k.toLowerCase());
  return KONAMI_SEQUENCE.every((expected, index) => tail[index] === expected);
}

/** Mantém apenas os últimos 10 eventos de tecla (buffer do Konami). */
export function pushKeyBuffer(buffer: string[], key: string): string[] {
  return [...buffer, key].slice(-KONAMI_SEQUENCE.length);
}

/** Sequências “G + tecla” para pular direto a uma área do app (desktop). */
export const GOTO_ROUTES: Record<string, string> = {
  h: '/', t: '/tarefas', a: '/agenda', n: '/anotacoes', f: '/financas', c: '/caixa', r: '/revisao', p: '/planejamento', m: '/mapas',
};

/** Devolve a rota quando as duas últimas teclas formam “G” + atalho de destino. */
export function resolveGotoSequence(keys: string[]): string | null {
  if (keys.length < 2) return null;
  const [first, second] = keys.slice(-2).map((key) => key.toLowerCase());
  if (first !== 'g' || !second) return null;
  return GOTO_ROUTES[second] ?? null;
}

export function shortcutsByGroup(group: ShortcutGroup): ShortcutDef[] {
  return SHORTCUTS.filter((item) => item.group === group);
}
