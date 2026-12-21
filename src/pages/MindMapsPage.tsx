import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Check, Download, ExternalLink, FileText, GitBranch, Image as ImageIcon, Link2, Loader2,
  Maximize2, Network, Plus, Redo2, Search, Sparkles, Trash2, Undo2, Unlink, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import { ConfirmDialog, Modal, PageHeader } from '@/components/ui';
import { downloadTextFile } from '@/services/dataTransfer';
import { cn } from '@/utils/date';
import {
  MIND_MAP_COLORS, MIND_MAP_REF_LABEL, MIND_MAP_REF_TYPES, addNode, editNode, edgesOf, labelEdge, linkNodes, mapLimits,
  mindMapFileName, moveNode, newMindMap, nodeById, organizeMindMap, outlineMindMap, removeNode, renameMindMap, rootOf,
  routeForRef, searchMindMaps, summaryOfMindMap, unlinkNodes,
  type MindMap, type MindMapNode, type MindMapPoint, type MindMapRefType,
} from '@/services/mindMap';
import { deleteMindMap, listMindMaps, loadRefCandidates, saveMindMap, type RefCandidate } from '@/services/mindMaps';
import { exportMindMapPng } from '@/services/mindMapImage';
import '@/styles/mindmap.css';

const MAX_HISTORY = 50;

type View = { x: number; y: number; zoom: number };
type Interaction =
  | { kind: 'node'; id: string; startX: number; startY: number; originX: number; originY: number; zoom: number }
  | { kind: 'pan'; startX: number; startY: number; viewX: number; viewY: number };

const clampZoom = (zoom: number) => Math.min(2.4, Math.max(0.4, zoom));

/** Desenho pequeno do mapa no cartão da lista: fios e nós, sem texto. */
function MiniMap({ map }: { map: MindMap }) {
  const limits = mapLimits(map);
  const width = Math.max(1, limits.maxX - limits.minX);
  const height = Math.max(1, limits.maxY - limits.minY);
  return (
    <svg className="mm-mini" viewBox={`${limits.minX} ${limits.minY} ${width} ${height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {map.edges.map((edge) => {
        const from = nodeById(map, edge.from);
        const to = nodeById(map, edge.to);
        return from && to ? <line key={edge.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} /> : null;
      })}
      {map.nodes.map((node) => <circle key={node.id} cx={node.x} cy={node.y} r={22} style={{ fill: node.color }} />)}
    </svg>
  );
}

function edgeMid(a: MindMapPoint, b: MindMapPoint): MindMapPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - Math.abs(b.x - a.x) * 0.08 };
}

export function MindMapsPage() {
  const [maps, setMaps] = useState<MindMap[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<MindMap | null>(null);
  const [past, setPast] = useState<MindMap[]>([]);
  const [future, setFuture] = useState<MindMap[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);

  const [view, setView] = useState<View>({ x: 360, y: 260, zoom: 1 });
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);

  const [textDraft, setTextDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [edgeLabelDraft, setEdgeLabelDraft] = useState('');
  const [refType, setRefType] = useState<MindMapRefType>('note');
  const [refQuery, setRefQuery] = useState('');
  const [refCandidates, setRefCandidates] = useState<RefCandidate[]>([]);

  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIdea, setNewIdea] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MindMap | null>(null);
  const [busy, setBusy] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<MindMap | null>(null);
  draftRef.current = draft;

  const load = useCallback(async () => {
    try {
      const list = await listMindMaps();
      setMaps(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os mapas mentais.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const persist = useCallback(async (map: MindMap) => {
    setSaving(true);
    try {
      const saved = await saveMindMap(map);
      setMaps((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o mapa.');
    } finally {
      setSaving(false);
    }
  }, []);

  /** Toda mudança passa por aqui: empilha histórico, grava e limpa o refazer. */
  const apply = useCallback((next: MindMap) => {
    const current = draftRef.current;
    if (!current || next === current) return;
    setPast((stack) => [...stack.slice(-(MAX_HISTORY - 1)), current]);
    setFuture([]);
    setDraft(next);
    void persist(next);
  }, [persist]);

  const undo = useCallback(() => {
    const current = draftRef.current;
    if (!current || past.length === 0) return;
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast(past.slice(0, -1));
    setFuture([current, ...future].slice(0, MAX_HISTORY));
    setDraft(previous);
    void persist(previous);
  }, [past, future, persist]);

  const redo = useCallback(() => {
    const current = draftRef.current;
    if (!current || future.length === 0) return;
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast([...past, current].slice(-MAX_HISTORY));
    setDraft(next);
    void persist(next);
  }, [past, future, persist]);

  const centerStage = useCallback(() => {
    const stage = stageRef.current;
    setView({ x: stage?.clientWidth ? stage.clientWidth / 2 : 360, y: stage?.clientHeight ? stage.clientHeight / 2 : 240, zoom: 1 });
  }, []);

  const openMap = (map: MindMap) => {
    setOpenId(map.id);
    setDraft(map);
    setPast([]);
    setFuture([]);
    setSelectedId(rootOf(map)?.id ?? null);
    setSelectedEdgeId(null);
    setLinkingFrom(null);
    setError(null);
    setFeedback(null);
    setSavedAt(null);
    window.setTimeout(centerStage, 0);
  };

  const closeMap = () => {
    setOpenId(null);
    setDraft(null);
    setPast([]);
    setFuture([]);
    setSelectedId(null);
    setSelectedEdgeId(null);
    setLinkingFrom(null);
    setInteraction(null);
    setDragPos(null);
  };

  // Ao abrir outro mapa, centraliza o palco depois que ele existe na tela.
  useEffect(() => {
    if (openId) centerStage();
  }, [openId, centerStage]);

  /* ------------------------------------------------------------- teclado -- */
  useEffect(() => {
    if (!openId) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target) && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target!.tagName) || target!.isContentEditable);
      if (event.key === 'Escape' && !typing) {
        if (linkingFrom) { setLinkingFrom(null); return; }
        if (selectedEdgeId) { setSelectedEdgeId(null); return; }
      }
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, linkingFrom, selectedEdgeId, undo, redo]);

  /* ---------------------------------------------------------------- zoom -- */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !openId) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      setView((current) => {
        const zoom = clampZoom(current.zoom * (event.deltaY < 0 ? 1.12 : 0.89));
        const factor = zoom / current.zoom;
        return { zoom, x: px - (px - current.x) * factor, y: py - (py - current.y) * factor };
      });
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [openId]);

  const zoomBy = (factor: number) => {
    const stage = stageRef.current;
    const px = stage?.clientWidth ? stage.clientWidth / 2 : 0;
    const py = stage?.clientHeight ? stage.clientHeight / 2 : 0;
    setView((current) => {
      const zoom = clampZoom(current.zoom * factor);
      const k = zoom / current.zoom;
      return { zoom, x: px - (px - current.x) * k, y: py - (py - current.y) * k };
    });
  };

  const toPlan = useCallback((clientX: number, clientY: number): MindMapPoint => {
    const rect = stageRef.current?.getBoundingClientRect();
    return {
      x: (clientX - (rect?.left ?? 0) - view.x) / view.zoom,
      y: (clientY - (rect?.top ?? 0) - view.y) / view.zoom,
    };
  }, [view]);

  /* ------------------------------------------------------------- arrasto -- */
  useEffect(() => {
    if (!interaction) return;
    const move = (event: PointerEvent) => {
      if (interaction.kind === 'pan') {
        setView((current) => ({
          zoom: current.zoom,
          x: interaction.viewX + (event.clientX - interaction.startX),
          y: interaction.viewY + (event.clientY - interaction.startY),
        }));
        return;
      }
      setDragPos({
        id: interaction.id,
        x: interaction.originX + (event.clientX - interaction.startX) / interaction.zoom,
        y: interaction.originY + (event.clientY - interaction.startY) / interaction.zoom,
      });
    };
    const up = () => {
      if (interaction.kind === 'node') {
        setDragPos((pos) => {
          const current = draftRef.current;
          if (current && pos && pos.id === interaction.id) {
            const next = moveNode(current, pos.id, { x: pos.x, y: pos.y });
            if (next !== current) {
              setPast((stack) => [...stack.slice(-(MAX_HISTORY - 1)), current]);
              setFuture([]);
              setDraft(next);
              void persist(next);
            }
          }
          return null;
        });
      }
      setInteraction(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [interaction, persist]);

  /* ------------------------------------------------------------ inspetor -- */
  const selectedNode = draft ? nodeById(draft, selectedId) : null;
  const selectedEdge = draft && selectedEdgeId ? draft.edges.find((edge) => edge.id === selectedEdgeId) ?? null : null;

  useEffect(() => {
    setTextDraft(selectedNode?.text ?? '');
    setNoteDraft(selectedNode?.note ?? '');
    setRefQuery('');
    setRefType(selectedNode?.ref?.type ?? 'note');
  }, [selectedNode?.id, selectedNode?.text, selectedNode?.note, selectedNode?.ref?.type]);

  useEffect(() => {
    setEdgeLabelDraft(selectedEdge?.label ?? '');
  }, [selectedEdge?.id, selectedEdge?.label]);

  useEffect(() => {
    if (!selectedNode) { setRefCandidates([]); return; }
    let alive = true;
    void loadRefCandidates(refType).then((list) => { if (alive) setRefCandidates(list); });
    return () => { alive = false; };
  }, [selectedNode?.id, refType]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleCandidates = useMemo(() => {
    const term = refQuery.trim().toLowerCase();
    const list = term ? refCandidates.filter((item) => item.label.toLowerCase().includes(term)) : refCandidates;
    return list.slice(0, 8);
  }, [refCandidates, refQuery]);

  /* -------------------------------------------------------------- ações -- */
  const createMap = async () => {
    setBusy(true);
    setError(null);
    try {
      const map = newMindMap(newName, newIdea.trim() || 'Ideia central');
      const saved = await saveMindMap(map);
      setMaps((prev) => [saved, ...prev]);
      setNewOpen(false);
      setNewName('');
      setNewIdea('');
      openMap(saved);
      setFeedback('Mapa criado. Tudo é salvo sozinho; use Ctrl+Z para desfazer um passo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o mapa.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteMindMap(deleteTarget.id);
      setMaps((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (openId === deleteTarget.id) closeMap();
      setFeedback(`Mapa “${deleteTarget.name}” excluído.`);
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o mapa.');
    } finally {
      setBusy(false);
    }
  };

  const addBranch = (parentId: string | null) => {
    if (!draft) return;
    const parent = nodeById(draft, parentId);
    const last = draft.nodes[draft.nodes.length - 1];
    const at = parent
      ? { x: parent.x + 230, y: parent.y + 104 }
      : last ? { x: last.x + 72, y: last.y + 104 } : { x: 0, y: 0 };
    const next = addNode(draft, 'Nova ideia', at, parentId);
    apply(next);
    const created = next.nodes[next.nodes.length - 1];
    if (created) setSelectedId(created.id);
    setSelectedEdgeId(null);
  };

  const onStageDoubleClick = (event: React.MouseEvent) => {
    if (!draft) return;
    const point = toPlan(event.clientX, event.clientY);
    const parentId = selectedNode && !linkingFrom ? selectedNode.id : null;
    const next = addNode(draft, 'Nova ideia', point, parentId);
    apply(next);
    const created = next.nodes[next.nodes.length - 1];
    if (created) setSelectedId(created.id);
    setSelectedEdgeId(null);
  };

  const onNodePointerDown = (event: React.PointerEvent, node: MindMapNode) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (linkingFrom && linkingFrom !== node.id) {
      apply(linkNodes(draft!, linkingFrom, node.id));
      const edge = draftRef.current?.edges[draftRef.current.edges.length - 1];
      setLinkingFrom(null);
      setSelectedEdgeId(edge?.id ?? null);
      setSelectedId(null);
      return;
    }
    setSelectedId(node.id);
    setSelectedEdgeId(null);
    setInteraction({
      kind: 'node', id: node.id, startX: event.clientX, startY: event.clientY,
      originX: node.x, originY: node.y, zoom: view.zoom,
    });
  };

  const onStagePointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    if (linkingFrom) { setLinkingFrom(null); return; }
    setSelectedId(null);
    setSelectedEdgeId(null);
    setInteraction({ kind: 'pan', startX: event.clientX, startY: event.clientY, viewX: view.x, viewY: view.y });
  };

  const commitText = () => {
    if (!draft || !selectedNode) return;
    if (!textDraft.trim() || textDraft === selectedNode.text) { setTextDraft(selectedNode.text); return; }
    apply(editNode(draft, selectedNode.id, { text: textDraft }));
  };
  const commitNote = () => {
    if (!draft || !selectedNode) return;
    if (noteDraft === (selectedNode.note ?? '')) return;
    apply(editNode(draft, selectedNode.id, { note: noteDraft }));
  };
  const commitEdgeLabel = () => {
    if (!draft || !selectedEdge) return;
    if (edgeLabelDraft.trim() === (selectedEdge.label ?? '')) return;
    apply(labelEdge(draft, selectedEdge.id, edgeLabelDraft));
  };

  const exportMarkdown = () => {
    if (!draft) return;
    try {
      downloadTextFile(mindMapFileName(draft, 'md'), outlineMindMap(draft), 'text/markdown;charset=utf-8');
      setFeedback('Contorno Markdown baixado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível exportar o Markdown.');
    }
  };

  const exportPng = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const file = await exportMindMapPng(draft);
      setFeedback(`Imagem “${file}” gerada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar a imagem.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => searchMindMaps(maps, query), [maps, query]);

  /* --------------------------------------------------------------- lista -- */
  if (!openId || !draft) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Segundo cérebro"
          title="Mapas mentais"
          description="Organize ideias visualmente: nós, fios com rótulo, cores e notas. Um nó pode apontar para uma anotação, tarefa, projeto, disciplina, trabalho, evento, hábito ou item da Biblioteca — o mapa organiza o pensamento; o grafo de conhecimento mostra o que já está ligado."
          actions={(
            <>
              <button type="button" className="btn-secondary" onClick={() => { setQuery(''); }}>
                <Network className="h-4 w-4" aria-hidden="true" /> {maps.length} {maps.length === 1 ? 'mapa' : 'mapas'}
              </button>
              <button type="button" className="btn-primary" onClick={() => setNewOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Novo mapa
              </button>
            </>
          )}
        />

        {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
        {feedback && <p className="text-sm text-[var(--ok)]" role="status">{feedback}</p>}

        <section className="card flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" aria-hidden="true" />
            <input className="input !pl-9" placeholder="Buscar por nome do mapa, nó, nota ou vínculo…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar mapas mentais" />
          </div>
          {query && (
            <button type="button" className="btn-ghost !min-h-9 !px-3 !text-xs" onClick={() => setQuery('')}>
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Limpar busca
            </button>
          )}
        </section>

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando mapas…</p>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <Network className="h-5 w-5" aria-hidden="true" />
            <p className="font-medium text-[var(--text)]">{maps.length === 0 ? 'Nenhum mapa ainda' : 'Nada com essa busca'}</p>
            <p className="max-w-md text-sm text-[var(--text-muted)]">
              {maps.length === 0
                ? 'Comece com uma ideia central — um projeto, uma matéria ou uma decisão — e vá puxando ramos. Os mapas ficam neste aparelho e entram no backup completo.'
                : 'Tente outro termo ou limpe a busca.'}
            </p>
            {maps.length === 0 && (
              <button type="button" className="btn-primary" onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Criar primeiro mapa</button>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((map) => {
              const summary = summaryOfMindMap(map);
              return (
                <article key={map.id} className="card mm-card p-4">
                  <button type="button" className="mm-card-open" onClick={() => openMap(map)} aria-label={`Abrir mapa ${map.name}`}>
                    <span className="mm-card-preview"><MiniMap map={map} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{map.name}</span>
                      {map.description && <span className="mt-0.5 line-clamp-2 block text-[12px] leading-5 text-[var(--text-muted)]">{map.description}</span>}
                      <span className="mt-1.5 block text-[11.5px] text-[var(--text-muted)]">
                        {summary.nodes} {summary.nodes === 1 ? 'nó' : 'nós'} · {summary.edges} {summary.edges === 1 ? 'ligação' : 'ligações'}{summary.linked ? ` · ${summary.linked} vinculado(s)` : ''}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-soft)]">Atualizado em {new Date(map.updatedAt).toLocaleDateString('pt-BR')}</span>
                    </span>
                  </button>
                  <button type="button" className="icon-btn mm-card-delete !h-8 !w-8 text-[var(--danger)]" onClick={() => setDeleteTarget(map)} aria-label={`Excluir mapa ${map.name}`}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}

        <p className="text-[11.5px] leading-5 text-[var(--text-muted)]">
          Os mapas são um espaço de rascunho visual: editar um nó <strong>não altera</strong> a anotação, tarefa ou projeto vinculado. O vínculo só serve para abrir o registro no ORBE.
        </p>

        <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Novo mapa mental" description="Dê um nome e a ideia central. Você pode mudar tudo depois.">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void createMap(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">Nome do mapa</span>
              <input className="input" value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} placeholder="Ex.: Projeto do app, Revisão de cálculo, Mudança de carreira" autoFocus />
            </label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Ideia central (opcional)</span>
              <input className="input" value={newIdea} maxLength={90} onChange={(e) => setNewIdea(e.target.value)} placeholder="Ideia central" />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn-secondary" onClick={() => setNewOpen(false)}>Cancelar</button>
              <button type="submit" className="btn-primary" disabled={busy || !newName.trim()}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />} Criar e abrir
              </button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          tone="danger"
          title="Excluir mapa mental?"
          description={deleteTarget ? `“${deleteTarget.name}” será apagado deste aparelho, com todos os nós e fios. Os registros vinculados (notas, tarefas, projetos) não são alterados.` : undefined}
          confirmLabel="Excluir mapa"
          busy={busy}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    );
  }

  /* ---------------------------------------------------------- mapa aberto -- */
  const root = rootOf(draft);
  const summary = summaryOfMindMap(draft);
  const nodeEdges = selectedNode ? edgesOf(draft, selectedNode.id) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost !min-h-9 !px-2.5" onClick={closeMap}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Mapas
        </button>
        <input
          className="input mm-name-input !min-h-9 !w-auto min-w-[180px] flex-1 !py-1 text-sm font-semibold sm:max-w-sm"
          value={draft.name}
          maxLength={80}
          aria-label="Nome do mapa"
          onChange={(e) => setDraft({ ...draft, name: e.target.value.slice(0, 80) })}
          onBlur={() => { const next = renameMindMap(draft, draft.name); if (next === draft) { if (!draft.name.trim()) setDraft({ ...draft, name: maps.find((m) => m.id === draft.id)?.name ?? 'Mapa sem nome' }); } else apply(next); }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        />
        <span className="mm-save-state text-[11.5px] text-[var(--text-muted)]" role="status">
          {saving ? 'Salvando…' : savedAt ? `Salvo às ${savedAt}` : 'Salvo neste aparelho'}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button type="button" className="icon-btn !h-9 !w-9" onClick={undo} disabled={past.length === 0} aria-label="Desfazer (Ctrl+Z)" title="Desfazer (Ctrl+Z)"><Undo2 className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" className="icon-btn !h-9 !w-9" onClick={redo} disabled={future.length === 0} aria-label="Refazer (Ctrl+Shift+Z)" title="Refazer (Ctrl+Shift+Z)"><Redo2 className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => apply(organizeMindMap(draft))} disabled={draft.nodes.length < 2} title="Espalhar os nós em anéis a partir da raiz">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Organizar
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={exportMarkdown}>
            <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Markdown
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void exportPng()} disabled={busy}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />} PNG
          </button>
        </div>
      </div>

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {feedback && <p className="text-sm text-[var(--ok)]" role="status">{feedback}</p>}

      <div className="mm-workspace">
        <section className="card mm-stage-wrap" aria-label={`Plano do mapa ${draft.name}`}>
          <div
            ref={stageRef}
            className={cn('mm-stage', interaction?.kind === 'pan' && 'is-panning', linkingFrom && 'is-linking')}
            onPointerDown={onStagePointerDown}
            onDoubleClick={onStageDoubleClick}
          >
            <div className="mm-plane" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
              <svg className="mm-edges" width="1" height="1" aria-hidden="true">
                {draft.edges.map((edge) => {
                  const from = nodeById(draft, edge.from);
                  const to = nodeById(draft, edge.to);
                  if (!from || !to) return null;
                  const mid = edgeMid(from, to);
                  return (
                    <path
                      key={edge.id}
                      d={`M ${from.x} ${from.y} Q ${mid.x} ${mid.y} ${to.x} ${to.y}`}
                      className={cn('mm-edge', selectedEdgeId === edge.id && 'is-selected')}
                    />
                  );
                })}
              </svg>
              {draft.edges.map((edge) => {
                const from = nodeById(draft, edge.from);
                const to = nodeById(draft, edge.to);
                if (!from || !to) return null;
                const mid = edgeMid(from, to);
                return (
                  <button
                    key={edge.id}
                    type="button"
                    className={cn('mm-edge-label', !edge.label && 'is-empty', selectedEdgeId === edge.id && 'is-selected')}
                    style={{ left: mid.x, top: mid.y }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => { setSelectedEdgeId(edge.id); setSelectedId(null); setLinkingFrom(null); }}
                    aria-label={edge.label ? `Ligação: ${edge.label}` : 'Editar ligação'}
                    title={edge.label || 'Editar ligação'}
                  >
                    {edge.label || '•'}
                  </button>
                );
              })}
              {draft.nodes.map((node) => {
                const pos = dragPos && dragPos.id === node.id ? dragPos : node;
                return (
                  <div
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    className={cn(
                      'mm-node',
                      selectedId === node.id && 'is-selected',
                      linkingFrom === node.id && 'is-source',
                      linkingFrom && linkingFrom !== node.id && 'is-target',
                    )}
                    style={{ left: pos.x, top: pos.y, borderColor: `${node.color}99`, ['--node-color' as string]: node.color }}
                    onPointerDown={(e) => onNodePointerDown(e, node)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(node.id); setSelectedEdgeId(null); } }}
                    aria-label={`Nó ${node.text}${node.ref ? `, vinculado a ${MIND_MAP_REF_LABEL[node.ref.type]}: ${node.ref.label}` : ''}`}
                  >
                    <span className="mm-node-bar" aria-hidden="true" />
                    <span className="mm-node-text">{node.text}</span>
                    {node.ref && <span className="mm-node-ref" style={{ color: node.color }}>{MIND_MAP_REF_LABEL[node.ref.type]}</span>}
                  </div>
                );
              })}
            </div>

            <div className="mm-zoom" onPointerDown={(e) => e.stopPropagation()}>
              <button type="button" className="icon-btn !h-8 !w-8" onClick={() => zoomBy(0.88)} aria-label="Diminuir zoom"><ZoomOut className="h-3.5 w-3.5" aria-hidden="true" /></button>
              <span className="tabular text-[11px] text-[var(--text-muted)]" aria-live="off">{Math.round(view.zoom * 100)}%</span>
              <button type="button" className="icon-btn !h-8 !w-8" onClick={() => zoomBy(1.14)} aria-label="Aumentar zoom"><ZoomIn className="h-3.5 w-3.5" aria-hidden="true" /></button>
              <button type="button" className="icon-btn !h-8 !w-8" onClick={centerStage} aria-label="Centralizar o mapa" title="Centralizar"><Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </div>

            <p className="mm-hint" aria-hidden="true">
              {linkingFrom ? 'Clique no nó de destino para ligar (Esc cancela).' : 'Arraste o plano para mover · roda do mouse ou +/- para zoom · clique duplo no vazio cria um nó'}
            </p>
          </div>
        </section>

        <aside className="card mm-inspector" aria-label="Inspetor do mapa">
          {selectedEdge ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Ligação</h2>
                <button type="button" className="icon-btn !h-7 !w-7" onClick={() => setSelectedEdgeId(null)} aria-label="Fechar ligação selecionada"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
              </div>
              <label className="block text-sm"><span className="mb-1 block font-medium">Rótulo do fio (opcional)</span>
                <input
                  className="input !min-h-9 !text-[13px]"
                  value={edgeLabelDraft}
                  maxLength={40}
                  placeholder="Ex.: depende de, leva a, etapa 1"
                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                  onBlur={commitEdgeLabel}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitEdgeLabel(); } }}
                />
              </label>
              <p className="text-[11.5px] leading-5 text-[var(--text-muted)]">
                Liga “{nodeById(draft, selectedEdge.from)?.text}” a “{nodeById(draft, selectedEdge.to)?.text}”. O fio não tem direção.
              </p>
              <button type="button" className="btn-secondary w-full !min-h-9 !text-xs text-[var(--danger)]" onClick={() => { apply(unlinkNodes(draft, selectedEdge.id)); setSelectedEdgeId(null); }}>
                <Unlink className="h-3.5 w-3.5" aria-hidden="true" /> Desligar estes nós
              </button>
            </div>
          ) : selectedNode ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{root?.id === selectedNode.id ? 'Ideia central (raiz)' : 'Nó selecionado'}</h2>
                <button type="button" className="icon-btn !h-7 !w-7" onClick={() => { setSelectedId(null); }} aria-label="Fechar nó selecionado"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
              </div>

              <label className="block text-sm"><span className="mb-1 block font-medium">Texto do nó</span>
                <input
                  className="input !min-h-9 !text-[13px]"
                  value={textDraft}
                  maxLength={90}
                  onChange={(e) => setTextDraft(e.target.value)}
                  onBlur={commitText}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitText(); } }}
                />
              </label>

              <div>
                <p className="mb-1 text-sm font-medium">Cor</p>
                <div className="mm-colors">
                  {MIND_MAP_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={cn('mm-color', selectedNode.color === color && 'is-active')}
                      style={{ ['--swatch' as string]: color }}
                      aria-label={`Pintar o nó com ${color}`}
                      aria-pressed={selectedNode.color === color}
                      onClick={() => apply(editNode(draft, selectedNode.id, { color }))}
                    />
                  ))}
                </div>
              </div>

              <label className="block text-sm"><span className="mb-1 block font-medium">Nota do nó (opcional)</span>
                <textarea
                  className="input min-h-[72px] !text-[13px]"
                  value={noteDraft}
                  maxLength={400}
                  placeholder="Só aparece neste mapa."
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onBlur={commitNote}
                />
              </label>

              <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                <p className="flex items-center gap-1.5 text-[12.5px] font-medium"><Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Vínculo com o ORBE</p>
                {selectedNode.ref ? (
                  <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                    <span className="min-w-0">
                      <span className="block text-[11px] text-[var(--text-muted)]">{MIND_MAP_REF_LABEL[selectedNode.ref.type]}</span>
                      <span className="block truncate font-medium">{selectedNode.ref.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <button type="button" className="icon-btn !h-7 !w-7" onClick={() => window.open(routeForRef(selectedNode.ref!), '_self')} aria-label="Abrir registro vinculado" title="Abrir no ORBE"><ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
                      <button type="button" className="icon-btn !h-7 !w-7" onClick={() => apply(editNode(draft, selectedNode.id, { ref: null }))} aria-label="Desvincular registro" title="Desvincular"><Unlink className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="mt-2 flex gap-1.5">
                      <select className="input !min-h-8 !w-auto !py-1 !text-xs" value={refType} onChange={(e) => setRefType(e.target.value as MindMapRefType)} aria-label="Tipo de registro para vincular">
                        {MIND_MAP_REF_TYPES.map((type) => <option key={type} value={type}>{MIND_MAP_REF_LABEL[type]}</option>)}
                      </select>
                      <input className="input !min-h-8 flex-1 !py-1 !text-xs" value={refQuery} onChange={(e) => setRefQuery(e.target.value)} placeholder={`Buscar ${MIND_MAP_REF_LABEL[refType].toLowerCase()}…`} aria-label="Buscar registro para vincular" />
                    </div>
                    {visibleCandidates.length > 0 ? (
                      <ul className="mt-1.5 max-h-32 space-y-1 overflow-y-auto">
                        {visibleCandidates.map((candidate) => (
                          <li key={candidate.id}>
                            <button
                              type="button"
                              className="w-full truncate rounded-lg border border-[var(--border)] px-2 py-1 text-left text-[11.5px] hover:border-[var(--border-strong)]"
                              onClick={() => apply(editNode(draft, selectedNode.id, { ref: { type: refType, id: candidate.id, label: candidate.label } }))}
                            >
                              + {candidate.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                        {refCandidates.length === 0 ? `Nenhum registro em ${MIND_MAP_REF_LABEL[refType]} para vincular.` : 'Nada com essa busca.'}
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="mm-inspector-actions">
                <button type="button" className="btn-secondary !min-h-9 !text-xs" onClick={() => addBranch(selectedNode.id)}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Novo ramo</button>
                {linkingFrom === selectedNode.id ? (
                  <button type="button" className="btn-secondary !min-h-9 !text-xs" onClick={() => setLinkingFrom(null)}><X className="h-3.5 w-3.5" aria-hidden="true" /> Cancelar ligação</button>
                ) : (
                  <button type="button" className="btn-secondary !min-h-9 !text-xs" onClick={() => { setLinkingFrom(selectedNode.id); setSelectedEdgeId(null); }} disabled={draft.nodes.length < 2}><GitBranch className="h-3.5 w-3.5" aria-hidden="true" /> Ligar a outro nó</button>
                )}
                <button type="button" className="btn-secondary !min-h-9 !text-xs text-[var(--danger)]" onClick={() => { apply(removeNode(draft, selectedNode.id)); setSelectedId(null); }}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remover nó</button>
              </div>

              <p className="text-[11.5px] leading-5 text-[var(--text-muted)]">
                {nodeEdges.length > 0 ? (
                  <>Liga a: {nodeEdges.map((view, index) => (
                    <span key={view.node.id}>{index > 0 && ', '}<button type="button" className="underline decoration-dotted underline-offset-2" onClick={() => { setSelectedId(view.node.id); setSelectedEdgeId(null); }}>{view.node.text}</button>{view.label && <em> ({view.label})</em>}</span>
                  ))}</>
                ) : 'Este nó ainda não liga a nenhum outro.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">{draft.name}</h2>
              <dl className="mm-stats">
                <div><dt>Nós</dt><dd>{summary.nodes}</dd></div>
                <div><dt>Ligações</dt><dd>{summary.edges}</dd></div>
                <div><dt>Vinculados ao ORBE</dt><dd>{summary.linked}</dd></div>
              </dl>
              <label className="block text-sm"><span className="mb-1 block font-medium">Descrição do mapa (opcional)</span>
                <textarea
                  className="input min-h-[64px] !text-[13px]"
                  defaultValue={draft.description}
                  maxLength={200}
                  key={draft.id}
                  placeholder="Para que serve este mapa?"
                  onBlur={(e) => { const next = renameMindMap(draft, draft.name, e.target.value); if (next !== draft) apply(next); }}
                />
              </label>
              <p className="text-[11.5px] leading-5 text-[var(--text-muted)]">
                Clique num nó para editar texto, cor, nota e vínculo. Clique num fio para dar rótulo ou desligar. Clique duplo no plano vazio cria um nó ali (ligado ao nó selecionado, se houver). <kbd className="mm-kbd">Ctrl</kbd>+<kbd className="mm-kbd">Z</kbd> desfaz e <kbd className="mm-kbd">Ctrl</kbd>+<kbd className="mm-kbd">Shift</kbd>+<kbd className="mm-kbd">Z</kbd> refaz.
              </p>
              <div className="mm-inspector-actions">
                <button type="button" className="btn-secondary !min-h-9 !text-xs" onClick={() => addBranch(null)}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Novo nó solto</button>
                <button type="button" className="btn-secondary !min-h-9 !text-xs" onClick={exportMarkdown}><Download className="h-3.5 w-3.5" aria-hidden="true" /> Exportar Markdown</button>
                <button type="button" className="btn-secondary !min-h-9 !text-xs" onClick={() => void exportPng()} disabled={busy}><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Exportar PNG</button>
              </div>
              {past.length > 0 && (
                <p className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]"><Check className="h-3.5 w-3.5 text-[var(--ok)]" aria-hidden="true" /> {past.length} passo(s) no histórico de desfazer</p>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
