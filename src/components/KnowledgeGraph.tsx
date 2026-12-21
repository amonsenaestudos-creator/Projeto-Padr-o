import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CircleDot, FileText, Network, RefreshCw } from 'lucide-react';
import type { Note } from '@/types';
import { LINKS_CHANGED_EVENT, listAllLinks, listLibrary } from '@/services/library';
import {
  GRAPH_NODE_TYPE_PT, buildKnowledgeGraph, layoutKnowledgeGraph,
  type GraphNode, type GraphNodeType, type KnowledgeGraph,
} from '@/services/knowledge';
import { cn } from '@/utils/date';

type Filter = 'all' | GraphNodeType;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'note', label: 'Anotações' },
  { id: 'library', label: 'Biblioteca' },
  { id: 'target', label: 'Entidades' },
  { id: 'ghost', label: 'Sem anotação' },
];

const NODE_RADIUS: Record<GraphNodeType, number> = { note: 9, library: 7.5, target: 6.5, ghost: 5.5 };

interface Props {
  notes: Note[];
  onOpenNote: (id: string) => void;
  onCreateNote: (title: string) => void;
  onOpenLibrary?: (id: string) => void;
}

/**
 * Mapa visual de conexões (grafo): anotações, itens da Biblioteca, entidades
 * vinculadas e wikilinks. Layout em anéis determinístico, filtros por tipo e
 * clique para abrir o registro. Funciona com toque e teclado.
 */
export function KnowledgeGraph({ notes, onOpenNote, onCreateNote, onOpenLibrary }: Props) {
  const navigate = useNavigate();
  const [graph, setGraph] = useState<KnowledgeGraph | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [library, links] = await Promise.all([listLibrary(), listAllLinks()]);
      setGraph(buildKnowledgeGraph({ notes, library, links }));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível montar o mapa.');
    }
  }, [notes]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const onChange = () => { void load(); };
    window.addEventListener(LINKS_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(LINKS_CHANGED_EVENT, onChange);
  }, [load]);

  const visible = useMemo(() => {
    if (!graph) return null;
    if (filter === 'all') return graph;
    const nodes = graph.nodes.filter((node) => node.type === filter);
    const ids = new Set(nodes.map((node) => node.id));
    return { nodes, edges: graph.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)) };
  }, [graph, filter]);

  const positioned = useMemo(() => (visible ? layoutKnowledgeGraph(visible) : []), [visible]);
  const byId = useMemo(() => new Map(positioned.map((node) => [node.id, node])), [positioned]);
  const focusId = hovered ?? selected;
  const neighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!focusId || !visible) return set;
    set.add(focusId);
    for (const edge of visible.edges) {
      if (edge.source === focusId) set.add(edge.target);
      if (edge.target === focusId) set.add(edge.source);
    }
    return set;
  }, [focusId, visible]);

  const selectedNode = selected ? byId.get(selected) ?? null : null;
  const counts = useMemo(() => {
    const map = new Map<GraphNodeType, number>();
    for (const node of graph?.nodes ?? []) map.set(node.type, (map.get(node.type) ?? 0) + 1);
    return map;
  }, [graph]);

  const openNode = (node: GraphNode) => {
    if (node.type === 'note') { onOpenNote(node.refId); return; }
    if (node.type === 'ghost') { onCreateNote(node.label); return; }
    if (node.type === 'library' && onOpenLibrary) { onOpenLibrary(node.refId); return; }
    if (node.to) navigate(node.to);
  };

  const openLabel = (node: GraphNode): string => {
    if (node.type === 'note') return 'Abrir anotação';
    if (node.type === 'ghost') return 'Criar anotação';
    if (node.type === 'library') return 'Abrir na Biblioteca';
    return 'Abrir módulo';
  };

  const edgeLabel = (kind: string) => (kind === 'wiki' ? 'wikilink' : kind === 'link' ? 'vínculo' : 'sem anotação');

  return (
    <section className="card p-4 md:p-5" aria-label="Mapa de conexões">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
            <Network className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Mapa de conexões
          </h2>
          <p className="mt-1 max-w-2xl text-[12.5px] leading-5 text-[var(--text-muted)]">
            Cada bolinha é uma anotação, um material da Biblioteca ou uma entidade vinculada. Passe o mouse para destacar
            vizinhos e clique para abrir. Linhas cheias são vínculos; tracejadas apontam para anotações que ainda não existem.
          </p>
        </div>
        <button type="button" className="btn-secondary !min-h-8 !px-3 !text-xs" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Atualizar
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar o mapa por tipo">
        {FILTERS.map((item) => {
          const count = item.id === 'all' ? graph?.nodes.length ?? 0 : counts.get(item.id) ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              className={cn('chip !min-h-8 !px-2.5 !text-[11.5px]', filter === item.id && 'chip-active')}
              aria-pressed={filter === item.id}
              onClick={() => { setFilter(item.id); setSelected(null); }}
            >
              {item.label} ({count})
            </button>
          );
        })}
      </div>

      {error && <p className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      {!graph ? (
        <p className="mt-6 text-center text-sm text-[var(--text-muted)]">Montando o mapa…</p>
      ) : graph.nodes.length === 0 ? (
        <div className="mt-4 rounded-[14px] border border-dashed border-[var(--border)] px-4 py-8 text-center">
          <CircleDot className="mx-auto h-5 w-5 text-[var(--text-soft)]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium">Nada para mapear ainda</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[var(--text-muted)]">
            Crie anotações, use <code className="md-inline-code">[[título]]</code> para ligar uma à outra e relacione materiais da Biblioteca a projetos e disciplinas.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
          <div className="relative overflow-hidden rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)]">
            {positioned.length === 0 ? (
              <p className="px-4 py-16 text-center text-sm text-[var(--text-muted)]">Nenhum item deste tipo no mapa.</p>
            ) : (
              <svg viewBox="0 0 760 560" className="block h-auto max-h-[600px] w-full" role="img" aria-label={`Mapa com ${visible?.nodes.length ?? 0} conexões`}>
                <g aria-hidden="true">
                  {visible?.edges.map((edge) => {
                    const a = byId.get(edge.source);
                    const b = byId.get(edge.target);
                    if (!a || !b) return null;
                    const related = focusId ? (edge.source === focusId || edge.target === focusId) : false;
                    const dim = focusId !== null && !related;
                    const stroke = edge.kind === 'link' ? 'var(--accent)' : edge.kind === 'wiki' ? 'var(--ok)' : 'var(--warn)';
                    return (
                      <line
                        key={edge.id}
                        x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                        stroke={stroke}
                        strokeWidth={related ? 2.2 : 1.3}
                        strokeOpacity={dim ? 0.12 : related ? 0.95 : 0.5}
                        strokeDasharray={edge.kind === 'unresolved' ? '5 5' : undefined}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </g>
                {positioned.map((node) => {
                  const r = NODE_RADIUS[node.type];
                  const isSelected = selected === node.id;
                  const dim = focusId !== null && !neighborIds.has(node.id);
                  const fill = node.type === 'note'
                    ? 'var(--accent)'
                    : node.type === 'library'
                      ? 'var(--text)'
                      : node.type === 'target'
                        ? 'var(--ok)'
                        : 'var(--warn)';
                  const label = node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label;
                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${GRAPH_NODE_TYPE_PT[node.type]}: ${node.label}`}
                      aria-pressed={isSelected}
                      transform={`translate(${node.x} ${node.y})`}
                      opacity={dim ? 0.28 : 1}
                      style={{ cursor: 'pointer', outline: 'none' }}
                      onClick={() => setSelected(node.id)}
                      onDoubleClick={() => openNode(node)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(node.id); }
                      }}
                      onMouseEnter={() => setHovered(node.id)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(node.id)}
                      onBlur={() => setHovered(null)}
                    >
                      <title>{`${GRAPH_NODE_TYPE_PT[node.type]}: ${node.label}`}</title>
                      {isSelected && <circle r={r + 6} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeOpacity={0.7} />}
                      <circle
                        r={r}
                        fill={node.type === 'ghost' ? 'var(--bg-elev)' : fill}
                        stroke={fill}
                        strokeWidth={node.type === 'ghost' ? 2 : 0}
                        strokeDasharray={node.type === 'ghost' ? '3 3' : undefined}
                      />
                      {node.type === 'note' && <circle r={r * 0.36} fill="var(--bg-elev)" fillOpacity={0.85} />}
                      <text
                        y={r + 13}
                        textAnchor="middle"
                        fontSize={10.5}
                        fontWeight={isSelected ? 700 : 500}
                        fill="var(--text)"
                        style={{ paintOrder: 'stroke', stroke: 'var(--bg-subtle)', strokeWidth: 3, strokeLinejoin: 'round' }}
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--accent)]" aria-hidden="true" /> Anotação</span>
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--text)]" aria-hidden="true" /> Biblioteca</span>
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--ok)]" aria-hidden="true" /> Entidade</span>
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-dashed border-[var(--warn)]" aria-hidden="true" /> Sem anotação</span>
            </div>
          </div>

          <aside className="min-w-0 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5" aria-live="polite">
            {selectedNode ? (
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">{GRAPH_NODE_TYPE_PT[selectedNode.type]}</p>
                <h3 className="mt-1 break-words text-sm font-semibold">{selectedNode.label}</h3>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{selectedNode.sublabel}</p>
                <div className="mt-2.5 space-y-1 text-xs text-[var(--text-muted)]">
                  {(visible?.edges ?? []).filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id).slice(0, 8).map((edge) => {
                    const other = byId.get(edge.source === selectedNode.id ? edge.target : edge.source);
                    if (!other) return null;
                    return (
                      <p key={edge.id} className="flex items-center gap-1.5 truncate">
                        <span className="shrink-0 rounded-full border border-[var(--border)] px-1.5 py-0.5 text-[10px]">{edgeLabel(edge.kind)}</span>
                        <button type="button" className="truncate text-left hover:text-[var(--text)] hover:underline" onClick={() => setSelected(other.id)}>{other.label}</button>
                      </p>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-primary !min-h-8 !px-3 !text-xs" onClick={() => openNode(selectedNode)}>
                    {openLabel(selectedNode)} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="btn-ghost !min-h-8 !px-2.5 !text-xs" onClick={() => setSelected(null)}>Limpar seleção</button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Como navegar</p>
                <ul className="mt-1.5 space-y-1.5 text-xs leading-5 text-[var(--text-muted)]">
                  <li>· Clique em uma bolinha para ver o tipo e os vizinhos.</li>
                  <li>· Clique de novo no botão de ação (ou dê dois cliques) para abrir.</li>
                  <li>· Use os filtros para isolar anotações, Biblioteca ou entidades.</li>
                  <li>· Escreva <code className="md-inline-code">[[Título]]</code> em qualquer anotação para criar uma ligação.</li>
                </ul>
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[var(--text-soft)]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" /> {graph.nodes.length} itens · {graph.edges.length} conexões
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
