import { describe, expect, it, vi } from 'vitest';
import { completeTerminalCommand, executeTerminalCommand, terminalWelcome, type TerminalContext } from './retroTerminal';

function makeContext(over: Partial<TerminalContext> = {}): TerminalContext {
  return {
    data: {
      today: '2026-03-10',
      now: new Date(2026, 2, 10, 14, 30),
      userName: 'Ana',
      tasks: [
        { title: 'Estudar biologia', status: 'pending', dueDate: '2026-03-09' },
        { title: 'Enviar relatório', status: 'pending', dueDate: '2026-03-12' },
        { title: 'Lavar roupa', status: 'completed', dueDate: '2026-03-08' },
      ],
      notes: [
        { title: 'Fotossíntese', content: 'Fase clara e escura', tags: ['biologia'] },
        { title: 'Ideias', content: 'App de receitas', tags: [] },
      ],
      events: [
        { title: 'Aula de biologia', startDate: '2026-03-10', startTime: '08:00' },
        { title: 'Prova de química', startDate: '2026-03-15', startTime: null },
      ],
      library: [{ title: 'Citologia.pdf', kind: 'pdf' }],
      linksCount: 2,
    },
    navigate: vi.fn(),
    toggleTheme: vi.fn(),
    toggleFocus: vi.fn(),
    discover1400: vi.fn(() => true),
    alreadyFound1400: false,
    ...over,
  };
}

describe('terminal retrô', () => {
  it('mostra boas-vindas com o nome quando existe', () => {
    const lines = terminalWelcome(makeContext().data);
    expect(lines[0]).toContain('ORBE // terminal retrô');
    expect(lines[1]).toContain('Ana');
    expect(lines[1]).toContain('não altera nada');
  });

  it('resume o dia com tarefas atrasadas e compromissos reais', () => {
    const result = executeTerminalCommand('hoje', makeContext());
    const text = result.lines.join('\n');
    expect(text).toContain('Tarefas para hoje ou atrasadas: 1');
    expect(text).toContain('[atrasada] Estudar biologia');
    expect(text).toContain('08:00 Aula de biologia');
    expect(text).not.toContain('Enviar relatório');
    expect(text).not.toContain('Lavar roupa');
  });

  it('conta tarefas e lista pendências sem misturar concluídas', () => {
    const result = executeTerminalCommand('tarefas', makeContext());
    const text = result.lines.join('\n');
    expect(text).toContain('3 tarefas: 2 pendentes e 1 concluída');
    expect(text).toContain('Estudar biologia');
    expect(text).not.toContain('Lavar roupa');
  });

  it('busca sem acento em tarefas, notas, agenda e biblioteca', () => {
    const result = executeTerminalCommand('buscar biologia', makeContext());
    const text = result.lines.join('\n');
    expect(text).toContain('[tarefa] Estudar biologia');
    expect(text).toContain('[anotação] Fotossíntese');
    expect(text).toContain('[agenda] 10/03/2026 — Aula de biologia');
    const none = executeTerminalCommand('buscar xyzabc', makeContext());
    expect(none.lines[0]).toContain('Nada encontrado');
  });

  it('abre módulos por apelido e fecha o terminal', () => {
    const ctx = makeContext();
    const result = executeTerminalCommand('ir conexoes', ctx);
    expect(ctx.navigate).toHaveBeenCalledWith('/anotacoes?view=connections');
    expect(result.close).toBe(true);
    expect(executeTerminalCommand('ir lugar-nenhum', makeContext()).lines[0]).toContain('Lugar desconhecido');
  });

  it('alterna tema e foco sem tocar em dados', () => {
    const ctx = makeContext();
    executeTerminalCommand('tema', ctx);
    executeTerminalCommand('foco', ctx);
    expect(ctx.toggleTheme).toHaveBeenCalledOnce();
    expect(ctx.toggleFocus).toHaveBeenCalledOnce();
  });

  it('revela a sala 1400 e informa se é a primeira vez', () => {
    const first = makeContext();
    const a = executeTerminalCommand('1400', first);
    expect(first.discover1400).toHaveBeenCalledOnce();
    expect(a.lines.join('\n')).toContain('Segredo registrado');
    const again = executeTerminalCommand('1400', makeContext({ discover1400: vi.fn(() => false), alreadyFound1400: true }));
    expect(again.lines.join('\n')).toContain('já conhecia');
  });

  it('trata comandos vazios, desconhecidos, limpar, sair e autocompletar', () => {
    expect(executeTerminalCommand('   ', makeContext()).lines).toEqual([]);
    expect(executeTerminalCommand('limpar', makeContext()).clear).toBe(true);
    expect(executeTerminalCommand('sair', makeContext()).close).toBe(true);
    expect(executeTerminalCommand('xyz', makeContext()).lines[0]).toContain('Comando não encontrado');
    expect(completeTerminalCommand('masc')).toBe('mascote');
    expect(completeTerminalCommand('a')).toBeNull();
    expect(completeTerminalCommand('')).toBeNull();
  });
});
