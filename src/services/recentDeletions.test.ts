import { beforeEach, describe, expect, it } from 'vitest';
import {
  RECENT_DELETIONS_KEY, RECENT_DELETIONS_LIMIT, clearRecentDeletions, findRecentDeletion, listRecentDeletionsOf,
  recordRecentDeletion, removeRecentDeletion, resetRecentDeletionsMemory, type StorageLike,
} from './recentDeletions';

function fakeStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

describe('recentDeletions', () => {
  beforeEach(() => resetRecentDeletionsMemory());

  it('registra, lista por tipo e busca exclusões', () => {
    const storage = fakeStorage();
    const task = recordRecentDeletion({ kind: 'task', label: 'Lavar louça', deletedAt: '2026-06-10T10:00:00.000Z', payload: { id: 't1' } }, storage);
    recordRecentDeletion({ kind: 'event', label: 'Consulta', deletedAt: '2026-06-10T11:00:00.000Z', payload: { id: 'e1' } }, storage);
    expect(listRecentDeletionsOf('task', storage)).toHaveLength(1);
    expect(listRecentDeletionsOf('event', storage)).toHaveLength(1);
    expect(findRecentDeletion(task.id, storage)?.label).toBe('Lavar louça');
  });

  it('remove e limpa registros', () => {
    const storage = fakeStorage();
    const a = recordRecentDeletion({ kind: 'task', label: 'A', deletedAt: '', payload: { id: 'a' } }, storage);
    removeRecentDeletion(a.id, storage);
    expect(listRecentDeletionsOf('task', storage)).toEqual([]);
    recordRecentDeletion({ kind: 'task', label: 'B', deletedAt: '', payload: { id: 'b' } }, storage);
    clearRecentDeletions(storage);
    expect(listRecentDeletionsOf('task', storage)).toEqual([]);
  });

  it('limita o tamanho e sobrevive a storage corrompido ou indisponível', () => {
    const storage = fakeStorage();
    for (let i = 0; i < RECENT_DELETIONS_LIMIT + 3; i++) {
      recordRecentDeletion({ kind: 'task', label: `T${i}`, deletedAt: '', payload: { id: String(i) } }, storage);
    }
    const stored = JSON.parse(storage.data.get(RECENT_DELETIONS_KEY)!);
    expect(stored).toHaveLength(RECENT_DELETIONS_LIMIT);
    expect(stored[0].label).toBe(`T${RECENT_DELETIONS_LIMIT + 2}`);

    const broken = fakeStorage();
    broken.data.set(RECENT_DELETIONS_KEY, '{não é json');
    expect(listRecentDeletionsOf('task', broken)).toEqual([]);

    const throwing: StorageLike = {
      getItem: () => { throw new Error('bloqueado'); },
      setItem: () => { throw new Error('cota'); },
      removeItem: () => { throw new Error('bloqueado'); },
    };
    const mem = recordRecentDeletion({ kind: 'event', label: 'Sem storage', deletedAt: '', payload: { id: 'x' } }, throwing);
    expect(findRecentDeletion(mem.id, throwing)?.label).toBe('Sem storage');
  });

  it('guarda anotações junto com tarefas e eventos, respeitando o limite', () => {
    const storage = fakeStorage();
    recordRecentDeletion({ kind: 'note', label: 'Resumo de história', deletedAt: '2026-12-19T09:00:00.000Z', payload: { id: 'n1', title: 'Resumo de história' } }, storage);
    recordRecentDeletion({ kind: 'task', label: 'Entregar trabalho', deletedAt: '2026-12-19T10:00:00.000Z', payload: { id: 't1' } }, storage);
    expect(listRecentDeletionsOf('note', storage).map((e) => e.id)).toHaveLength(1);
    expect(listRecentDeletionsOf('task', storage)).toHaveLength(1);

    for (let i = 0; i < RECENT_DELETIONS_LIMIT + 2; i += 1) {
      recordRecentDeletion({ kind: 'note', label: `Nota ${i}`, deletedAt: '', payload: { id: `n${i}` } }, storage);
    }
    const notes = listRecentDeletionsOf('note', storage);
    expect(notes.length).toBeLessThanOrEqual(RECENT_DELETIONS_LIMIT);
    expect(listRecentDeletionsOf('task', storage)).toHaveLength(0);
  });

  it('ignora entradas inválidas no armazenamento', () => {
    const storage = fakeStorage();
    storage.data.set(RECENT_DELETIONS_KEY, JSON.stringify([{ id: 'ok', kind: 'task', label: 'Válida', deletedAt: '', payload: {} }, null, { id: 3 }]));
    expect(listRecentDeletionsOf('task', storage).map((e) => e.id)).toEqual(['ok']);
  });
});
