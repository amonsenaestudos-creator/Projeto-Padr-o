import { describe, expect, it } from 'vitest';
import { globalSearch, normalizeSearch, type SearchSources } from './search';
import type { LibraryItem } from './library';
import type { Note } from '@/types';

const emptySources = (overrides: Partial<SearchSources> = {}): SearchSources => ({
  tasks: [], notes: [], events: [], assignments: [], subjects: [], habits: [], projects: [], routines: [], ...overrides,
});

const libraryItem = (overrides: Partial<LibraryItem> = {}): LibraryItem => ({
  id: 'lib-1', title: 'Resumo de biologia', kind: 'file', description: 'Citologia e genética', url: '', folder: 'Escola',
  tags: ['prova', 'capítulo 3'], favorite: false, fileKey: null, fileName: 'biologia-celula.pdf', fileType: 'application/pdf',
  fileSize: 1024, note: '', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', ...overrides,
});

const note = (overrides: Partial<Note> = {}): Note => ({
  id: 'note-1', title: 'Ideia de projeto', content: 'Criar um painel de estudos', category: 'ideas', tags: ['estudos', 'react'],
  pinned: false, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', ...overrides,
});

describe('globalSearch', () => {
  it('normaliza acentos e maiúsculas', () => {
    expect(normalizeSearch('  Genética  ')).toBe('genetica');
  });

  it('encontra itens da Biblioteca por título, descrição, tags, pasta, nome do arquivo e tipo', () => {
    const sources = emptySources({ library: [libraryItem()] });
    for (const term of ['biologia', 'citologia', 'prova', 'Escola', 'celula.pdf', 'PDF']) {
      const found = globalSearch(term, sources);
      expect(found.some((r) => r.group === 'Biblioteca' && r.id === 'lib-1'), `termo: ${term}`).toBe(true);
    }
    const result = globalSearch('biologia', sources)[0]!;
    expect(result.group).toBe('Biblioteca');
    expect(result.to).toBe('/biblioteca');
    expect(result.subtitle).toContain('Arquivo');
    expect(result.subtitle).toContain('pasta Escola');
  });

  it('não devolve itens da Biblioteca quando nada combina', () => {
    const sources = emptySources({ library: [libraryItem()] });
    expect(globalSearch('fotossíntese', sources)).toEqual([]);
  });

  it('busca anotações por título, conteúdo e tags e mostra as tags no subtítulo', () => {
    const sources = emptySources({ notes: [note()] });
    expect(globalSearch('painel', sources)[0]).toMatchObject({ group: 'Anotações', id: 'note-1', to: '/anotacoes' });
    const byTag = globalSearch('react', sources);
    expect(byTag).toHaveLength(1);
    expect(byTag[0]!.subtitle).toContain('#react');
  });

  it('exige todos os termos e respeita o limite por grupo', () => {
    const notes = Array.from({ length: 8 }, (_, i) => note({ id: `n-${i}`, title: `Estudo dirigido ${i}` }));
    const sources = emptySources({ notes, library: [libraryItem({ title: 'Estudo de caso' })] });
    const found = globalSearch('estudo dirigido', sources, 3);
    expect(found.filter((r) => r.group === 'Anotações')).toHaveLength(3);
    expect(found.some((r) => r.group === 'Biblioteca')).toBe(false);
    expect(globalSearch('estudo caso', sources).map((r) => r.group)).toEqual(['Biblioteca']);
  });
});
