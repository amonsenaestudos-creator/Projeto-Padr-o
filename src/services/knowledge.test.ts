import { describe, expect, it } from 'vitest';
import type { Note } from '@/types';
import type { ItemLink, LibraryItem } from './library';
import {
  buildKnowledgeGraph, extractWikiLinks, layoutKnowledgeGraph, noteBacklinks, normalizeTitle,
  resolveWikiLinks, tagCounts,
} from './knowledge';

const TODAY = '2026-03-10';

const note = (over: Partial<Note>): Note => ({
  id: over.id ?? 'n1', title: over.title ?? 'Nota', content: over.content ?? '',
  category: over.category ?? 'personal', tags: over.tags ?? [], pinned: false,
  createdAt: TODAY, updatedAt: over.updatedAt ?? TODAY, ...over,
});

const libItem = (over: Partial<LibraryItem>): LibraryItem => ({
  id: over.id ?? 'l1', title: over.title ?? 'Material', kind: over.kind ?? 'pdf',
  description: '', url: '', folder: '', tags: [], favorite: false,
  fileKey: null, fileName: null, fileType: null, fileSize: null, note: '',
  createdAt: TODAY, updatedAt: TODAY, ...over,
});

const link = (over: Partial<ItemLink>): ItemLink => ({
  id: over.id ?? 'k1', itemId: over.itemId ?? 'n1', itemType: over.itemType ?? 'note',
  targetType: over.targetType ?? 'project', targetId: over.targetId ?? 'p1',
  targetLabel: over.targetLabel ?? 'Projeto X', createdAt: TODAY, ...over,
});

describe('wikilinks', () => {
  it('extrai títulos, apelidos e seções, sem duplicar', () => {
    const links = extractWikiLinks('Veja [[Célula]] e [[Célula|a célula]] e [[Mitose#Fases|fases]]. Depois [[célula]].');
    expect(links).toEqual([
      { title: 'Célula', alias: null },
      { title: 'Mitose', alias: 'fases' },
    ]);
    expect(extractWikiLinks('sem links [[ ]] aqui')).toEqual([]);
  });

  it('resolve por título ignorando maiúsculas, acentos e espaços extras', () => {
    const notes = [note({ id: 'a', title: 'Célula' }), note({ id: 'b', title: 'Mitose' })];
    const result = resolveWikiLinks('[[ celula ]] e [[Mitose|divisão]] e [[Fotossíntese]]', notes);
    expect(result.resolved.map((r) => r.note.id)).toEqual(['a', 'b']);
    expect(result.resolved[1]!.alias).toBe('divisão');
    expect(result.unresolved.map((u) => u.title)).toEqual(['Fotossíntese']);
    expect(normalizeTitle('  CéLUla  ')).toBe('celula');
  });

  it('lista backlinks por wikilink e por menção, sem incluir a própria nota', () => {
    const target = note({ id: 't', title: 'Fotossíntese' });
    const notes = [
      target,
      note({ id: 'w', title: 'Resumo', content: 'Estudar [[Fotossíntese]] hoje', updatedAt: '2026-03-09' }),
      note({ id: 'm', title: 'Prova', content: 'A prova cai fotossíntese e respiração.', updatedAt: '2026-03-10' }),
      note({ id: 'x', title: 'Outra', content: 'nada a ver' }),
    ];
    const backlinks = noteBacklinks(target, notes);
    expect(backlinks.map((b) => [b.note.id, b.via])).toEqual([['m', 'mention'], ['w', 'wiki']]);
  });

  it('conta tags normalizadas por frequência', () => {
    const notes = [
      note({ tags: ['Escola', 'resumo'] }),
      note({ id: 'n2', tags: ['escola'] }),
    ];
    expect(tagCounts(notes)).toEqual([{ tag: 'escola', count: 2 }, { tag: 'resumo', count: 1 }]);
  });
});

describe('grafo de conexões', () => {
  const notes = [
    note({ id: 'n1', title: 'Célula', content: 'Liga [[Mitose]] e [[Fotossíntese]]' }),
    note({ id: 'n2', title: 'Mitose', content: '' }),
  ];
  const library = [libItem({ id: 'l1', title: 'Citologia.pdf' }), libItem({ id: 'l2', title: 'Sem vínculo' })];
  const links = [
    link({ id: 'k1', itemId: 'n1', itemType: 'note', targetType: 'project', targetId: 'p1', targetLabel: 'Projeto X' }),
    link({ id: 'k2', itemId: 'l1', itemType: 'library', targetType: 'subject', targetId: 's1', targetLabel: 'Biologia' }),
  ];

  it('cria nós de notas, biblioteca vinculada e entidades, mais arestas de vínculo e wikilink', () => {
    const graph = buildKnowledgeGraph({ notes, library, links });
    const ids = graph.nodes.map((n) => n.id);
    expect(ids).toContain('note:n1');
    expect(ids).toContain('note:n2');
    expect(ids).toContain('library:l1');
    expect(ids).not.toContain('library:l2');
    expect(ids).toContain('target:project:p1');
    expect(ids).toContain('target:subject:s1');
    expect(ids).toContain('ghost:fotossintese');
    expect(graph.nodes.find((n) => n.id === 'library:l1')?.to).toBe('/biblioteca?item=l1');
    expect(graph.nodes.find((n) => n.id === 'target:project:p1')?.to).toBe('/projetos');
    expect(graph.edges).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: 'note:n1', target: 'target:project:p1', kind: 'link' }),
      expect.objectContaining({ source: 'library:l1', target: 'target:subject:s1', kind: 'link' }),
      expect.objectContaining({ source: 'note:n1', target: 'note:n2', kind: 'wiki' }),
      expect.objectContaining({ source: 'note:n1', target: 'ghost:fotossintese', kind: 'unresolved' }),
    ]));
    expect(graph.edges).toHaveLength(4);
  });

  it('posiciona os nós dentro da área e de forma determinística', () => {
    const graph = buildKnowledgeGraph({ notes, library, links });
    const a = layoutKnowledgeGraph(graph, 800, 600);
    const b = layoutKnowledgeGraph(graph, 800, 600);
    expect(a).toEqual(b);
    expect(a).toHaveLength(graph.nodes.length);
    for (const node of a) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(800);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(600);
    }
    const single = layoutKnowledgeGraph({ nodes: [graph.nodes[0]!], edges: [] });
    expect(single[0]).toMatchObject({ x: 380, y: 280 });
  });

  it('não cria arestas duplicadas quando o mesmo vínculo se repete', () => {
    const graph = buildKnowledgeGraph({ notes: [notes[0]!], library, links: [links[0]!, { ...links[0]!, id: 'k9' }] });
    expect(graph.edges.filter((e) => e.kind === 'link')).toHaveLength(1);
  });
});
