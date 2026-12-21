import type { Note } from '@/types';
import type { ItemLink, LibraryItem, LibraryLinkTarget } from './library';
import { LINK_TARGET_PT } from './library';

/**
 * Segundo cérebro: wikilinks `[[Título]]`, backlinks, índice de tags e grafo
 * de conexões. Funções puras (testáveis) + um carregador que lê o banco local.
 */

export function normalizeTitle(value: string): string {
  return value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
}

export interface WikiLinkRef {
  title: string;
  alias: string | null;
}

/** Extrai `[[Título]]`, `[[Título|apelido]]` e `[[Título#seção]]` sem duplicar. */
export function extractWikiLinks(content: string): WikiLinkRef[] {
  const seen = new Set<string>();
  const out: WikiLinkRef[] = [];
  const re = /\[\[([^[\]\n]+?)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(content))) {
    const inner = match[1] ?? '';
    const [rawTarget, ...rest] = inner.split('|');
    const target = (rawTarget ?? '').split('#')[0]?.trim() ?? '';
    if (!target) continue;
    const key = normalizeTitle(target);
    if (seen.has(key)) continue;
    seen.add(key);
    const alias = rest.join('|').trim();
    out.push({ title: target, alias: alias || null });
  }
  return out;
}

export interface ResolvedWikiLink extends WikiLinkRef {
  note: Note;
}

export interface WikiResolution {
  resolved: ResolvedWikiLink[];
  unresolved: WikiLinkRef[];
}

/** Casa os wikilinks do texto com as anotações existentes (título sem diferenciar maiúsculas/acentos). */
export function resolveWikiLinks(content: string, notes: Note[]): WikiResolution {
  const byTitle = new Map<string, Note>();
  for (const note of notes) {
    const key = normalizeTitle(note.title);
    if (key && !byTitle.has(key)) byTitle.set(key, note);
  }
  const resolved: ResolvedWikiLink[] = [];
  const unresolved: WikiLinkRef[] = [];
  for (const link of extractWikiLinks(content)) {
    const note = byTitle.get(normalizeTitle(link.title));
    if (note) resolved.push({ ...link, note });
    else unresolved.push(link);
  }
  return { resolved, unresolved };
}

export interface NoteBacklink {
  note: Note;
  via: 'wiki' | 'mention';
}

/**
 * Backlinks de uma anotação: outras notas que a citam com `[[título]]` ou que
 * mencionam o título no texto. Não inclui a própria nota.
 */
export function noteBacklinks(target: Note, notes: Note[]): NoteBacklink[] {
  const targetKey = normalizeTitle(target.title);
  if (!targetKey) return [];
  const byTitle = new Map<string, Note>();
  for (const note of notes) {
    const key = normalizeTitle(note.title);
    if (key && !byTitle.has(key)) byTitle.set(key, note);
  }
  const out: NoteBacklink[] = [];
  for (const note of notes) {
    if (note.id === target.id) continue;
    const links = extractWikiLinks(note.content);
    const viaWiki = links.some((link) => {
      const hit = byTitle.get(normalizeTitle(link.title));
      return hit?.id === target.id;
    });
    if (viaWiki) { out.push({ note, via: 'wiki' }); continue; }
    // Menção simples só conta para títulos com alguma substância (evita "oi", "a").
    if (targetKey.length >= 4 && normalizeTitle(note.content).includes(targetKey)) {
      out.push({ note, via: 'mention' });
    }
  }
  return out.sort((a, b) => b.note.updatedAt.localeCompare(a.note.updatedAt));
}

export interface TagCount {
  tag: string;
  count: number;
}

export function tagCounts(notes: Note[]): TagCount[] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    for (const raw of note.tags) {
      const tag = raw.trim().toLowerCase();
      if (!tag) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts, ([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/* ------------------------------- grafo ------------------------------- */

export type GraphNodeType = 'note' | 'library' | 'target' | 'ghost';
export type GraphEdgeKind = 'link' | 'wiki' | 'unresolved';

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  sublabel: string;
  refId: string;
  /** Rota para abrir o registro ao clicar (ausente em fantasma). */
  to?: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: GraphEdgeKind;
}

export interface KnowledgeGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export const GRAPH_NODE_TYPE_PT: Record<GraphNodeType, string> = {
  note: 'Anotação',
  library: 'Biblioteca',
  target: 'Entidade',
  ghost: 'Sem anotação',
};

function routeForTarget(targetType: LibraryLinkTarget, targetId: string): string {
  if (targetType === 'task') return '/tarefas';
  if (targetType === 'event') return '/agenda';
  if (targetType === 'subject') return '/estudos';
  if (targetType === 'project') return '/projetos';
  if (targetType === 'leisure') return '/lazer';
  if (targetType === 'assignment') return '/trabalhos';
  return `/anotacoes?note=${encodeURIComponent(targetId)}`;
}

const MAX_GHOSTS = 40;

/**
 * Monta o grafo a partir de anotações, itens da Biblioteca e vínculos.
 * - Notas sempre aparecem (mesmo isoladas).
 * - Itens da Biblioteca aparecem só quando têm vínculo.
 * - Entidades aparecem só quando algum item/nota aponta para elas.
 * - `[[links]]` resolvidos viram arestas entre notas; não resolvidos viram fantasmas.
 */
export function buildKnowledgeGraph(input: { notes: Note[]; library: LibraryItem[]; links: ItemLink[] }): KnowledgeGraph {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();

  for (const note of input.notes) {
    nodes.set(`note:${note.id}`, {
      id: `note:${note.id}`, type: 'note', label: note.title, sublabel: 'Anotação', refId: note.id,
      to: `/anotacoes?note=${encodeURIComponent(note.id)}`,
    });
  }
  const libraryById = new Map(input.library.map((item) => [item.id, item]));

  const addEdge = (source: string, target: string, kind: GraphEdgeKind) => {
    if (source === target) return;
    const id = `${source}->${target}:${kind}`;
    if (!edges.has(id)) edges.set(id, { id, source, target, kind });
  };

  for (const link of input.links) {
    const source = `${link.itemType === 'note' ? 'note' : 'library'}:${link.itemId}`;
    if (!nodes.has(source)) {
      if (link.itemType === 'note') continue;
      const item = libraryById.get(link.itemId);
      if (!item) continue;
      nodes.set(source, {
        id: source, type: 'library', label: item.title, sublabel: `Biblioteca · ${item.kind}`, refId: item.id,
        to: `/biblioteca?item=${encodeURIComponent(item.id)}`,
      });
    }
    const targetId = `target:${link.targetType}:${link.targetId}`;
    if (!nodes.has(targetId)) {
      nodes.set(targetId, {
        id: targetId, type: 'target', label: link.targetLabel,
        sublabel: LINK_TARGET_PT[link.targetType] ?? 'Entidade', refId: link.targetId,
        to: routeForTarget(link.targetType, link.targetId),
      });
    }
    addEdge(source, targetId, 'link');
  }

  // Wikilinks entre anotações.
  const notesByTitle = new Map<string, Note>();
  for (const note of input.notes) {
    const key = normalizeTitle(note.title);
    if (key && !notesByTitle.has(key)) notesByTitle.set(key, note);
  }
  const ghostSeen = new Set<string>();
  for (const note of input.notes) {
    const source = `note:${note.id}`;
    for (const link of extractWikiLinks(note.content)) {
      const key = normalizeTitle(link.title);
      const hit = notesByTitle.get(key);
      if (hit) {
        addEdge(source, `note:${hit.id}`, 'wiki');
        continue;
      }
      if (ghostSeen.has(key) || ghostSeen.size >= MAX_GHOSTS) continue;
      ghostSeen.add(key);
      const ghostId = `ghost:${key}`;
      nodes.set(ghostId, { id: ghostId, type: 'ghost', label: link.title, sublabel: 'Sem anotação', refId: key });
      addEdge(source, ghostId, 'unresolved');
    }
  }

  return { nodes: Array.from(nodes.values()), edges: Array.from(edges.values()) };
}

export interface PositionedNode extends GraphNode {
  x: number;
  y: number;
}

const RING: Record<GraphNodeType, number> = { note: 0.3, ghost: 0.2, library: 0.42, target: 0.46 };
const TYPE_ORDER: GraphNodeType[] = ['note', 'ghost', 'library', 'target'];

/**
 * Layout determinístico em anéis concêntricos por tipo (notas no centro,
 * biblioteca e entidades por fora). Sem física aleatória: o mesmo grafo
 * sempre gera a mesma imagem, o que ajuda a reconhecer o mapa.
 */
export function layoutKnowledgeGraph(graph: KnowledgeGraph, width = 760, height = 560): PositionedNode[] {
  const cx = width / 2;
  const cy = height / 2;
  const base = Math.min(width, height) / 2 - 34;
  const positioned: PositionedNode[] = [];
  for (const type of TYPE_ORDER) {
    const group = graph.nodes
      .filter((node) => node.type === type)
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.id.localeCompare(b.id));
    if (group.length === 0) continue;
    const radius = base * RING[type];
    const offset = type === 'note' ? -Math.PI / 2 : type === 'library' ? -Math.PI / 4 : 0;
    group.forEach((node, index) => {
      if (group.length === 1 && type === 'note') {
        positioned.push({ ...node, x: cx, y: cy });
        return;
      }
      const angle = offset + (index / group.length) * Math.PI * 2;
      positioned.push({
        ...node,
        x: Math.round((cx + Math.cos(angle) * radius) * 10) / 10,
        y: Math.round((cy + Math.sin(angle) * radius) * 10) / 10,
      });
    });
  }
  return positioned;
}

/** Carrega o grafo real do aparelho (notas + biblioteca + vínculos). */
export async function loadKnowledgeGraph(): Promise<KnowledgeGraph> {
  const [{ listNotes }, { listLibrary, listAllLinks }] = await Promise.all([
    import('./notes'),
    import('./library'),
  ]);
  const [notes, library, links] = await Promise.all([listNotes(), listLibrary(), listAllLinks()]);
  return buildKnowledgeGraph({ notes, library, links });
}
