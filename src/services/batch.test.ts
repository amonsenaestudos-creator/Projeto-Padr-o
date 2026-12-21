import { describe, expect, it } from 'vitest';
import {
  batchFileName, describeBatchOutcome, exportSelectedLibrary, isBatchComplete, notesToMarkdown, pruneSelection, runBatch, selectRange, toggleId,
  type BatchOutcome,
} from './batch';

describe('operações em lote — regra pura', () => {
  it('alterna ids sem mutar o conjunto original', () => {
    const original = new Set(['a']);
    const added = toggleId(original, 'b');
    expect([...added].sort()).toEqual(['a', 'b']);
    expect([...original]).toEqual(['a']);
    expect([...toggleId(added, 'a')]).toEqual(['b']);
  });

  it('Shift seleciona o intervalo entre a âncora e o alvo, inclusive nas duas direções', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    expect([...selectRange(ids, 'b', 'd', new Set())].sort()).toEqual(['b', 'c', 'd']);
    expect([...selectRange(ids, 'd', 'b', new Set(['e']))].sort()).toEqual(['b', 'c', 'd', 'e']);
    expect([...selectRange(ids, null, 'c', new Set())]).toEqual(['c']);
    expect([...selectRange(ids, 'sumiu', 'c', new Set())]).toEqual(['c']);
    expect([...selectRange(ids, 'a', 'sumiu', new Set(['b']))]).toEqual(['b']);
  });

  it('descarta da seleção ids que não existem mais', () => {
    expect([...pruneSelection(new Set(['a', 'b', 'c']), ['b', 'c', 'd'])].sort()).toEqual(['b', 'c']);
    expect([...pruneSelection(new Set(), ['a'])]).toEqual([]);
  });

  it('isola falhas por item: uma exceção não interrompe as demais', async () => {
    const tried: string[] = [];
    const outcome = await runBatch(['a', 'b', 'c', 'd'], async (id) => {
      tried.push(id);
      if (id === 'b') throw new Error('travou');
      if (id === 'd') throw new Error('sem permissão');
    });
    expect(tried).toEqual(['a', 'b', 'c', 'd']);
    expect(outcome).toEqual({
      total: 4,
      succeeded: ['a', 'c'],
      failed: [{ id: 'b', error: 'travou' }, { id: 'd', error: 'sem permissão' }],
    });
    expect(isBatchComplete(outcome)).toBe(false);
  });

  it('descreve sucesso total, parcial e falha completa sem exagerar o resultado', async () => {
    const ok: BatchOutcome = { total: 2, succeeded: ['a', 'b'], failed: [] };
    const partial: BatchOutcome = { total: 3, succeeded: ['a'], failed: [{ id: 'b', error: 'x' }, { id: 'c', error: 'y' }] };
    const none: BatchOutcome = { total: 1, succeeded: [], failed: [{ id: 'a', error: 'x' }] };
    const empty: BatchOutcome = { total: 0, succeeded: [], failed: [] };
    expect(describeBatchOutcome(ok, 'concluir', 'concluída(s)', 'tarefa', 'tarefas')).toBe('2 tarefas concluída(s).');
    expect(describeBatchOutcome({ total: 1, succeeded: ['a'], failed: [] }, 'excluir', 'excluída(s)', 'tarefa', 'tarefas')).toBe('1 tarefa excluída(s).');
    expect(describeBatchOutcome(partial, 'concluir', 'concluída(s)', 'tarefa', 'tarefas')).toBe('Parcial: 1 de 3 tarefas concluída(s); 2 falharam e continuam como estavam.');
    expect(describeBatchOutcome(none, 'concluir', 'concluída(s)', 'tarefa', 'tarefas')).toBe('Nada foi alterado: 1 tarefa falharam ao concluir.');
    expect(describeBatchOutcome(empty, 'excluir', 'excluída(s)', 'tarefa', 'tarefas')).toBe('Nenhum item selecionado para excluir.');
    expect(isBatchComplete(ok)).toBe(true);
    expect(isBatchComplete(empty)).toBe(false);
  });

  it('gera nome de arquivo estável com a data', () => {
    expect(batchFileName('tarefas-selecionadas', 'json', new Date(2026, 11, 20))).toBe('orbe-tarefas-selecionadas-2026-12-20.json');
  });

  it('exporta anotações selecionadas em Markdown legível', () => {
    const md = notesToMarkdown([
      { title: 'Cálculo', content: 'Limites e derivadas', tags: ['prova', 'resumo'], category: 'study', updatedAt: '2026-12-18T10:00:00Z' },
      { title: 'Vazia', content: '   ', tags: [], category: 'ideas' },
    ]);
    expect(md).toContain('# Cálculo');
    expect(md).toContain('Tags: #prova #resumo');
    expect(md).toContain('Atualizada: 2026-12-18');
    expect(md).toContain('Limites e derivadas');
    expect(md).toContain('# Vazia');
    expect(md).toContain('_(sem conteúdo)_');
    expect(md).toContain('\n---\n');
  });

  it('exporta itens da biblioteca em JSON e Markdown sem bytes de arquivo', () => {
    const bundle = exportSelectedLibrary([
      { id: 'a', title: 'Resumo', kind: 'note', url: '', note: 'Texto', description: 'Desc', folder: 'Faculdade', tags: ['prova'], fileName: undefined },
      { id: 'b', title: 'Foto', kind: 'image', url: '', note: '', description: '', folder: '', tags: [], fileName: 'foto.png' },
    ], new Date(2026, 11, 20));
    expect(bundle.count).toBe(2);
    expect(bundle.filenameJson).toBe('orbe-biblioteca-selecionada-2026-12-20.json');
    expect(bundle.filenameMarkdown).toBe('orbe-biblioteca-selecionada-2026-12-20.md');
    const parsed = JSON.parse(bundle.json);
    expect(parsed.kind).toBe('central-rotina-library');
    expect(parsed.items).toHaveLength(2);
    expect(bundle.json).not.toContain('base64');
    expect(bundle.markdown).toContain('## Resumo');
    expect(bundle.markdown).toContain('pasta: Faculdade');
    expect(bundle.markdown).toContain('#prova');
  });
});
