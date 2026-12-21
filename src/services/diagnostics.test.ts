import { describe, expect, it } from 'vitest';
import { analyzeSnapshot, brokenEdgesOf, brokenRefNodesOf, isValidDate, orphanLinksOf, type DiagnosticSnapshot } from './diagnostics';
import { addNode, editNode, linkNodes, newMindMap, rootOf } from './mindMap';

function emptySnapshot(): DiagnosticSnapshot {
  return { tasks: [], projects: [], assignments: [], subjects: [], events: [], notes: [], habits: [], habitLogs: [], libraryItems: [], itemLinks: [], mindMaps: [] };
}

describe('diagnóstico de integridade — regra pura', () => {
  it('retrato vazio ou coerente não gera problemas', () => {
    const report = analyzeSnapshot(emptySnapshot(), new Date('2026-12-20T12:00:00Z'));
    expect(report.ok).toBe(true);
    expect(report.issues).toHaveLength(0);
    expect(report.totals).toEqual({ critical: 0, warning: 0, info: 0 });
    expect(report.checkedAt).toBe('2026-12-20T12:00:00.000Z');
  });

  it('valida datas de calendário de verdade (não só o formato)', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('28/02/2026')).toBe(false);
    expect(isValidDate('')).toBe(false);
  });

  it('encontra referências quebradas e ordena por gravidade', () => {
    const snapshot = emptySnapshot();
    snapshot.tasks = [
      { id: 't1', title: 'Estudar', projectId: 'p-sumiu' },
      { id: 't2', title: '   ' },
      { id: 't3', title: 'Sem data', dueTime: '08:00' },
    ];
    snapshot.events = [
      { id: 'e1', title: 'Prova', startDate: '2026-02-30' },
      { id: 'e2', title: 'Reunião', startDate: '2026-12-22', startTime: '10:00', endDate: '2026-12-22', endTime: '09:00' },
      { id: 'e3', title: 'Aula', startDate: '2026-12-22', startTime: '25:00', relatedSubjectId: 's-sumiu' },
    ];
    snapshot.assignments = [{ id: 'a1', title: 'Artigo', subjectId: 's-sumiu' }];
    const report = analyzeSnapshot(snapshot);
    const byCode = Object.fromEntries(report.issues.map((issue) => [issue.code, issue]));

    expect(report.ok).toBe(false);
    expect(report.issues[0]?.severity).toBe('critical');
    expect(byCode['event-invalid-date']).toMatchObject({ severity: 'critical', count: 1, fixable: false });
    expect(byCode['event-invalid-date']?.samples).toEqual(['Prova']);
    expect(byCode['event-end-before-start']).toMatchObject({ severity: 'warning', count: 1, fixable: false });
    expect(byCode['event-invalid-time']?.count).toBe(1);
    expect(byCode['event-orphan-subject']).toMatchObject({ count: 1, fixable: true });
    expect(byCode['task-orphan-project']).toMatchObject({ count: 1, fixable: true });
    expect(byCode['task-orphan-project']?.samples).toEqual(['Estudar']);
    expect(byCode['task-missing-title']?.fixable).toBe(false);
    expect(byCode['task-time-without-date']).toMatchObject({ severity: 'info', fixable: true });
    expect(byCode['assignment-orphan-subject']?.count).toBe(1);
    expect(report.totals.critical).toBe(1);
    expect(report.totals.info).toBe(1);
    expect(report.issues.every((issue) => issue.solution.trim().length > 10)).toBe(true);
  });

  it('limita amostras e resume o excesso', () => {
    const snapshot = emptySnapshot();
    snapshot.tasks = ['A', 'B', 'C', 'D', 'E'].map((title, index) => ({ id: `t${index}`, title, projectId: 'sumiu' }));
    const issue = analyzeSnapshot(snapshot).issues.find((item) => item.code === 'task-orphan-project')!;
    expect(issue.count).toBe(5);
    expect(issue.samples).toEqual(['A', 'B', 'C', '+2 outro(s)']);
  });

  it('detecta registros de hábito órfãos e repetidos, itens sem título e anotações vazias', () => {
    const snapshot = emptySnapshot();
    snapshot.habits = [{ id: 'h1', name: 'Água' }];
    snapshot.habitLogs = [
      { id: 'l1', habitId: 'h1', date: '2026-12-19' },
      { id: 'l2', habitId: 'h1', date: '2026-12-19' },
      { id: 'l3', habitId: 'h1', date: '2026-12-20' },
      { id: 'l4', habitId: 'h-sumiu', date: '2026-12-20' },
    ];
    snapshot.libraryItems = [{ id: 'b1', title: '  ', kind: 'link' }];
    snapshot.notes = [{ id: 'n1', title: '', content: '' }, { id: 'n2', title: 'Com conteúdo', content: 'texto' }];
    const report = analyzeSnapshot(snapshot);
    const byCode = Object.fromEntries(report.issues.map((issue) => [issue.code, issue]));
    expect(byCode['habit-log-orphan']).toMatchObject({ count: 1, fixable: true });
    expect(byCode['habit-log-duplicate']).toMatchObject({ count: 1, fixable: true });
    expect(byCode['library-missing-title']).toMatchObject({ count: 1, fixable: true });
    expect(byCode['note-empty']).toMatchObject({ count: 1, fixable: false });
  });

  it('encontra vínculos da Biblioteca cujo dono ou alvo não existe', () => {
    const snapshot = emptySnapshot();
    snapshot.tasks = [{ id: 't1', title: 'Tarefa viva' }];
    snapshot.notes = [{ id: 'n1', title: 'Nota', content: 'x' }];
    snapshot.libraryItems = [{ id: 'b1', title: 'Livro', kind: 'link' }];
    snapshot.itemLinks = [
      { id: 'k1', itemId: 'b1', itemType: 'library', targetType: 'task', targetId: 't1', targetLabel: 'Tarefa viva' },
      { id: 'k2', itemId: 'b1', itemType: 'library', targetType: 'task', targetId: 't-sumiu', targetLabel: 'Sumiu' },
      { id: 'k3', itemId: 'b-sumiu', itemType: 'library', targetType: 'note', targetId: 'n1', targetLabel: 'Nota' },
      { id: 'k4', itemId: 'n1', itemType: 'note', targetType: 'note', targetId: 'n1', targetLabel: 'Nota' },
      { id: 'k5', itemId: 'b1', itemType: 'library', targetType: 'leisure', targetId: 'lz1', targetLabel: 'Lazer' },
    ];
    expect(orphanLinksOf(snapshot).map((link) => link.id)).toEqual(['k2', 'k3']);
    const issue = analyzeSnapshot(snapshot).issues.find((item) => item.code === 'item-link-orphan')!;
    expect(issue).toMatchObject({ count: 2, fixable: true });
    expect(issue.samples).toEqual(['Sumiu', 'Nota']);
  });

  it('encontra fios e vínculos quebrados em mapas mentais', () => {
    let map = newMindMap('Plano', 'Raiz');
    const root = rootOf(map)!;
    map = addNode(map, 'Filho', { x: 200, y: 0 }, root.id);
    map = editNode(map, root.id, { ref: { type: 'task', id: 't-sumiu', label: 'Sumiu' } });
    const broken = { ...map, edges: [...map.edges, { id: 'fio-x', from: root.id, to: 'no-sumiu', label: '' }] };
    const snapshot = emptySnapshot();
    snapshot.mindMaps = [broken];
    expect(brokenEdgesOf(broken)).toEqual(['fio-x']);
    expect(brokenRefNodesOf(broken, snapshot)).toEqual([root.id]);

    const report = analyzeSnapshot(snapshot);
    const byCode = Object.fromEntries(report.issues.map((issue) => [issue.code, issue]));
    expect(byCode['mindmap-broken-edge']).toMatchObject({ count: 1, fixable: true, samples: ['Plano'] });
    expect(byCode['mindmap-broken-ref']).toMatchObject({ count: 1, fixable: true });

    // Com a tarefa existindo, o vínculo deixa de ser problema.
    snapshot.tasks = [{ id: 't-sumiu', title: 'Tarefa' }];
    expect(brokenRefNodesOf(broken, snapshot)).toEqual([]);
    expect(linkNodes(map, root.id, 'x')).toBe(map);
  });
});
