import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bold, Check, Code, Code2, Columns2, Eye, FileDown, FilePlus2, Heading2, Italic, Link2, List, ListChecks, Minus, Network, Pencil, Pin, PinOff, Plus,
  Quote, SquareCheck, Tags, Trash2, X,
} from 'lucide-react';
import { useNoteStore } from '@/stores/noteStore';
import type { Note } from '@/types';
import type { NoteInput } from '@/services/notes';
import { cn, formatDateBR } from '@/utils/date';
import { ConfirmDialog, SkeletonList, PageHeader } from '@/components/ui';
import { BatchBar } from '@/components/BatchBar';
import {
  batchFileName, describeBatchOutcome, isBatchComplete, notesToMarkdown, pruneSelection, runBatch, selectRange, toggleId,
} from '@/services/batch';
import { downloadTextFile } from '@/services/dataTransfer';
import { listDeletedNotes, restoreDeletedNote } from '@/services/notes';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { NoteRelations } from '@/components/LinkedKnowledge';
import { KnowledgeGraph } from '@/components/KnowledgeGraph';
import { MarkdownView, normalizedTitles } from '@/utils/markdown';
import { noteBacklinks, normalizeTitle, tagCounts } from '@/services/knowledge';
import {
  completeWikiLink, getWikiQuery, toggleLinePrefix, wikiSuggestions, wrapSelection,
  type TextEdit,
} from '@/utils/noteEditor';

const categories: [string, string][] = [
  ['personal', 'Pessoal'], ['study', 'Estudos'], ['school', 'Escola'], ['ideas', 'Ideias'], ['work', 'Trabalho'], ['other', 'Outros'],
];
const catLabel = (c: string) => categories.find(([v]) => v === c)?.[1] ?? 'Pessoal';

const EDITOR_MODE_KEY = 'orbe_note_editor_mode';
type EditorMode = 'write' | 'split' | 'preview';
type ViewMode = 'notes' | 'connections';
type SortMode = 'recent' | 'created' | 'title';

function readEditorMode(): EditorMode {
  try {
    const saved = localStorage.getItem(EDITOR_MODE_KEY);
    if (saved === 'write' || saved === 'split' || saved === 'preview') return saved;
  } catch { /* localStorage indisponível */ }
  return 'split';
}

export function NotesPage() {
  const notes = useNoteStore((s) => s.notes);
  const loading = useNoteStore((s) => s.loading);
  const load = useNoteStore((s) => s.load);
  const create = useNoteStore((s) => s.create);
  const update = useNoteStore((s) => s.update);
  const remove = useNoteStore((s) => s.remove);
  const togglePinned = useNoteStore((s) => s.togglePinned);
  const navigate = useNavigate();

  // A partir de 1024px o módulo vira uma mesa de trabalho: explorador + editor + backlinks.
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const [view, setView] = useState<ViewMode>('notes');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>('recent');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmDeleteEditor, setConfirmDeleteEditor] = useState(false);
  const [deleted, setDeleted] = useState<Array<{ id: string; label: string; deletedAt: string }>>(() => listDeletedNotes());
  const [trashOpen, setTrashOpen] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ run: () => void } | null>(null);
  const [confirmWiki, setConfirmWiki] = useState<string | null>(null);
  const [creatingWiki, setCreatingWiki] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setDeleted(listDeletedNotes()); }, [notes]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Acesso direto vindo de um backlink (/anotacoes?note=ID) ou do mapa (?view=connections).
  useEffect(() => {
    const noteId = searchParams.get('note');
    const viewParam = searchParams.get('view');
    if (!noteId && !viewParam) return;
    if (noteId && notes.length === 0) return; // espera o banco carregar
    if (viewParam === 'connections') setView('connections');
    if (noteId) {
      const target = notes.find((n) => n.id === noteId);
      if (target) {
        setEditing(target);
        setFormOpen(true);
        setFormDirty(false);
        setView('notes');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, notes, setSearchParams]);

  const runGuarded = useCallback((action: () => void) => {
    if (formDirty) setPendingAction({ run: action });
    else action();
  }, [formDirty]);

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditing(null);
    setFormDirty(false);
    setConfirmDeleteEditor(false);
  }, []);

  const openFormNow = useCallback((note: Note | null) => {
    setView('notes');
    setEditing(note);
    setFormOpen(true);
    setFormDirty(false);
    setConfirmDeleteEditor(false);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openForm = (note: Note | null) => runGuarded(() => openFormNow(note));
  const requestClose = () => runGuarded(closeForm);
  const changeView = (next: ViewMode) => runGuarded(() => { setView(next); if (next === 'connections') closeForm(); });
  // closeForm dentro de runGuarded não deve limpar o dirty antes de trocar de view; ok: a ação é executada depois de confirmar.

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (category !== 'all' && n.category !== category) return false;
      if (activeTag && !n.tags.some((t) => t.toLowerCase() === activeTag)) return false;
      if (!q) return true;
      return `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'pt-BR');
      if (sort === 'created') return b.createdAt.localeCompare(a.createdAt);
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [notes, search, category, activeTag, sort]);

  /* ------------------------- operações em lote ------------------------- */
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNote, setBatchNote] = useState<{ tone: 'ok' | 'danger' | 'info'; text: string; undo?: () => Promise<void> } | null>(null);
  const [batchConfirmDelete, setBatchConfirmDelete] = useState(false);

  const tags = useMemo(() => tagCounts(notes), [notes]);

  const filteredIds = useMemo(() => filtered.map((n) => n.id), [filtered]);
  const selectedNotes = useMemo(() => notes.filter((n) => selected.has(n.id)), [notes, selected]);
  useEffect(() => {
    setSelected((prev) => {
      const next = pruneSelection(prev, notes.map((n) => n.id));
      return next.size === prev.size ? prev : next;
    });
  }, [notes]);

  const startSelecting = () => { setSelecting(true); setSelected(new Set()); setAnchor(null); setBatchNote(null); };
  const exitSelecting = () => { setSelecting(false); setSelected(new Set()); setAnchor(null); setBatchNote(null); };
  const toggleSelect = (id: string, extend: boolean) => {
    setSelected((prev) => (extend ? selectRange(filteredIds, anchor, id, prev) : toggleId(prev, id)));
    setAnchor(id);
  };
  const selectAllVisible = () => setSelected(new Set(filteredIds));

  const runNoteBatch = async (verb: string, participle: string, action: (note: Note) => Promise<void>) => {
    const targets = selectedNotes;
    if (targets.length === 0) return null;
    setBatchBusy(true); setBatchNote(null);
    const byId = new Map(targets.map((n) => [n.id, n] as const));
    const outcome = await runBatch(targets.map((n) => n.id), async (id) => {
      const note = byId.get(id);
      if (!note) throw new Error('Anotação não encontrada.');
      await action(note);
    });
    setBatchNote({ tone: outcome.failed.length ? 'danger' : 'ok', text: describeBatchOutcome(outcome, verb, participle, 'anotação', 'anotações') });
    if (isBatchComplete(outcome)) setSelected(new Set());
    setBatchBusy(false);
    return outcome;
  };

  const batchPin = async (pinned: boolean) => {
    await runNoteBatch(pinned ? 'fixar' : 'desafixar', pinned ? 'fixada(s)' : 'desafixada(s)', async (note) => {
      if (note.pinned === pinned) return;
      await togglePinned(note.id);
    });
  };

  const batchCategory = async (nextCategory: string) => {
    await runNoteBatch('categorizar', 'categorizada(s)', async (note) => {
      if (note.category === nextCategory) return;
      await update(note.id, { title: note.title, content: note.content, category: nextCategory, tags: note.tags, pinned: note.pinned });
    });
  };

  const batchExport = () => {
    const targets = selectedNotes;
    if (targets.length === 0) return;
    const filename = batchFileName('anotacoes-selecionadas', 'md');
    downloadTextFile(filename, notesToMarkdown(targets), 'text/markdown;charset=utf-8');
    setBatchNote({ tone: 'ok', text: `Arquivo “${filename}” baixado com ${targets.length} anotação(ões) em Markdown.` });
  };

  const runBatchDelete = async () => {
    setBatchConfirmDelete(false);
    const before = new Set(listDeletedNotes().map((entry) => entry.id));
    const outcome = await runNoteBatch('excluir', 'excluída(s)', async (note) => { await remove(note.id); });
    if (editing && outcome?.succeeded.includes(editing.id)) closeForm();
    const fresh = listDeletedNotes().filter((entry) => !before.has(entry.id));
    if (outcome && fresh.length > 0) {
      setBatchNote((prev) => (prev ? {
        ...prev,
        undo: async () => {
          const undoOutcome = await runBatch(fresh.map((entry) => entry.id), async (deletionId) => {
            const restored = await restoreDeletedNote(deletionId);
            if (!restored) throw new Error('A anotação não está mais disponível para restauração.');
          });
          await load();
          setDeleted(listDeletedNotes());
          setBatchNote({
            tone: undoOutcome.failed.length ? 'danger' : 'ok',
            text: undoOutcome.failed.length
              ? `Restauração parcial: ${undoOutcome.succeeded.length} de ${undoOutcome.total} restaurada(s); ${undoOutcome.failed.length} falharam.`
              : `${undoOutcome.succeeded.length} ${undoOutcome.succeeded.length === 1 ? 'anotação restaurada' : 'anotações restauradas'} da lixeira.`,
          });
        },
      } : prev));
    }
  };

  const handleBatchUndo = async () => {
    const undo = batchNote?.undo;
    if (!undo) return;
    setBatchBusy(true);
    try { await undo(); } catch (err) {
      setBatchNote({ tone: 'danger', text: err instanceof Error ? err.message : 'Não foi possível desfazer.' });
    } finally { setBatchBusy(false); }
  };

  const handleSubmit = async (input: NoteInput) => {
    setNotice(null);
    if (editing) {
      await update(editing.id, input);
      const updated = useNoteStore.getState().notes.find((n) => n.id === editing.id) ?? null;
      setEditing(updated);
      setFormOpen(true);
      setFormDirty(false);
      setNotice('Anotação salva.');
      return;
    }
    const before = new Set(useNoteStore.getState().notes.map((n) => n.id));
    await create(input);
    const created = useNoteStore.getState().notes.find((n) => !before.has(n.id));
    if (created) {
      setEditing(created);
      setFormOpen(true);
    }
    setFormDirty(false);
    setNotice(created ? 'Anotação criada.' : 'Anotação salva.');
  };

  const requestDelete = (note: Note) => {
    setConfirmId(note.id);
  };

  const deleteNote = async (note: Note) => {
    await remove(note.id);
    setConfirmId(null);
    setDeleted(listDeletedNotes());
    if (editing?.id === note.id) closeForm();
    setNotice(`“${note.title}” foi para a lixeira e pode ser restaurada.`);
  };

  // Wikilink clicado: abre a anotação existente ou pergunta antes de criar.
  const handleWikiClick = (title: string) => {
    const target = notes.find((n) => normalizeTitle(n.title) === normalizeTitle(title));
    if (target) {
      if (editing?.id === target.id) return;
      openForm(target);
      return;
    }
    setConfirmWiki(title);
  };

  const createFromWiki = async () => {
    const title = confirmWiki?.trim();
    if (!title) return;
    setCreatingWiki(true);
    setError(null);
    try {
      const existing = useNoteStore.getState().notes.find((n) => normalizeTitle(n.title) === normalizeTitle(title));
      if (existing) {
        setConfirmWiki(null);
        openFormNow(existing);
        return;
      }
      await create({ title, content: '', category: 'personal', tags: [], pinned: false });
      const created = useNoteStore.getState().notes.find((n) => normalizeTitle(n.title) === normalizeTitle(title));
      setConfirmWiki(null);
      if (created) openFormNow(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a anotação.');
      setConfirmWiki(null);
    } finally {
      setCreatingWiki(false);
    }
  };

  const totalTags = useMemo(() => tags.length, [tags]);
  const pinnedCount = useMemo(() => notes.filter((n) => n.pinned).length, [notes]);

  const editorCard = formOpen ? (
    <div className="card p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="section-title">{editing ? 'Edição' : 'Captura'}</p>
          <h2 className="mt-1.5 text-lg font-semibold">{editing ? 'Editar anotação' : 'Nova anotação'}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {notice && <span className="text-xs font-medium text-[var(--ok)]" role="status">{notice}</span>}
          {editing && (
            <button
              type="button"
              className="btn-ghost !min-h-8 !px-2.5 text-xs text-[var(--danger)]"
              onClick={() => setConfirmDeleteEditor(true)}
            >
              Excluir
            </button>
          )}
          <button type="button" className="btn-ghost !min-h-8 !px-2.5 text-xs" onClick={requestClose}>Fechar</button>
        </div>
      </div>
      <NoteEditor
        key={editing?.id ?? 'nova'}
        initial={editing}
        notes={notes}
        onDirtyChange={setFormDirty}
        onCancel={requestClose}
        onSubmit={handleSubmit}
        onWikiClick={handleWikiClick}
      />
      {editing && <NoteRelations noteId={editing.id} />}
    </div>
  ) : null;

  const filterBar = (
    <div className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          className="input sm:max-w-sm"
          placeholder="Buscar por título, texto ou tag..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Buscar anotações"
        />
        <select
          className="input !min-h-9 !w-auto !py-1.5 text-xs"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortMode)}
          aria-label="Ordenar anotações"
        >
          <option value="recent">Fixadas e recentes</option>
          <option value="created">Criadas por último</option>
          <option value="title">Título (A–Z)</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={cn('chip', category === 'all' && 'chip-active')} onClick={() => setCategory('all')}>Todas ({notes.length})</button>
        {categories.filter(([v]) => notes.some((n) => n.category === v)).map(([v, l]) => (
          <button key={v} className={cn('chip', category === v && 'chip-active')} onClick={() => setCategory(v)}>{l}</button>
        ))}
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Tags className="h-3.5 w-3.5 text-[var(--text-soft)]" aria-hidden="true" />
          {tags.slice(0, 18).map(({ tag, count }) => (
            <button
              key={tag}
              type="button"
              className={cn('rounded-full border px-2 py-0.5 text-[11px] transition-colors', activeTag === tag ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)]')}
              aria-pressed={activeTag === tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
            >
              #{tag} <span className="opacity-60">{count}</span>
            </button>
          ))}
          {activeTag && (
            <button type="button" className="text-[11px] text-[var(--accent)] hover:underline" onClick={() => setActiveTag(null)}>Limpar tag</button>
          )}
        </div>
      )}
    </div>
  );

  const filteredCards = filtered.length === 0 ? (
    <div className="card p-8 text-center">
      <p className="text-base font-semibold">Nada encontrado</p>
      <p className="mt-1 text-sm text-[var(--text-muted)]">Tente outra palavra ou limpe os filtros.</p>
      <button className="btn-secondary mt-4" onClick={() => { setSearch(''); setCategory('all'); setActiveTag(null); }}>Limpar filtros</button>
    </div>
  ) : (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {filtered.map((n) => (selecting ? (
        <div key={n.id} className="flex items-start gap-2">
          <button
            type="button"
            role="checkbox"
            aria-checked={selected.has(n.id)}
            aria-label={`Selecionar anotação ${n.title}`}
            className="batch-check"
            onClick={(e) => toggleSelect(n.id, e.shiftKey)}
          >
            {selected.has(n.id) && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
          </button>
          <div className="min-w-0 flex-1">
            <NoteCard
              note={n}
              active={formOpen && editing?.id === n.id}
              confirming={confirmId === n.id}
              onOpen={() => toggleSelect(n.id, false)}
              onTogglePinned={() => void togglePinned(n.id)}
              onRequestDelete={() => requestDelete(n)}
              onCancelDelete={() => setConfirmId(null)}
              onConfirmDelete={() => void deleteNote(n)}
            />
          </div>
        </div>
      ) : (
        <NoteCard
          key={n.id}
          note={n}
          active={formOpen && editing?.id === n.id}
          confirming={confirmId === n.id}
          onOpen={() => openForm(n)}
          onTogglePinned={() => void togglePinned(n.id)}
          onRequestDelete={() => requestDelete(n)}
          onCancelDelete={() => setConfirmId(null)}
          onConfirmDelete={() => void deleteNote(n)}
        />
      )))}
    </div>
  );

  const trashSection = deleted.length > 0 && (
    <section className="card p-4 md:p-5" aria-label="Anotações excluídas recentemente">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Excluídas recentemente</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">As últimas anotações apagadas ficam aqui e podem voltar. A lixeira completa está em Dados &amp; IA → Lixeira.</p>
        </div>
        <button className="btn-ghost px-2.5 py-1.5 text-xs" aria-expanded={trashOpen} onClick={() => setTrashOpen((v) => !v)}>
          {trashOpen ? 'Ocultar' : `Ver ${deleted.length} ${deleted.length === 1 ? 'item' : 'itens'}`}
        </button>
      </div>
      {trashOpen && (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {deleted.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{entry.label}</p>
                <p className="text-[11px] text-[var(--text-soft)]">Excluída em {entry.deletedAt ? formatDateBR(entry.deletedAt.slice(0, 10)) : '—'}</p>
              </div>
              <button
                className="btn-secondary px-3 py-1.5 text-xs"
                disabled={restoring === entry.id}
                onClick={async () => {
                  setRestoring(entry.id);
                  try {
                    const ok = await restoreDeletedNote(entry.id);
                    if (ok) { await load(); setDeleted(listDeletedNotes()); }
                  } finally { setRestoring(null); }
                }}
              >
                {restoring === entry.id ? 'Restaurando...' : 'Restaurar'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Pessoal"
        title="Anotações"
        description="Seu segundo cérebro: escreva em Markdown, conecte com [[wikilinks]], veja backlinks e abra o mapa de conexões."
        actions={(
          <>
            <div className="flex items-center gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--bg-elev)] p-1" role="group" aria-label="Modo de visualização">
              <button
                type="button"
                className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors', view === 'notes' ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]')}
                aria-pressed={view === 'notes'}
                onClick={() => changeView('notes')}
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" /> Anotações
              </button>
              <button
                type="button"
                className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-medium transition-colors', view === 'connections' ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]')}
                aria-pressed={view === 'connections'}
                onClick={() => changeView('connections')}
              >
                <Network className="h-3.5 w-3.5" aria-hidden="true" /> Conexões
              </button>
            </div>
            {selecting ? (
              <button className="btn-secondary self-start sm:self-auto" onClick={exitSelecting} aria-pressed="true">Sair da seleção</button>
            ) : (
              <>
                <button className="btn-secondary self-start sm:self-auto" onClick={startSelecting} disabled={filtered.length === 0}>
                  <SquareCheck className="h-4 w-4" aria-hidden="true" /> Selecionar
                </button>
                <button className="btn-primary self-start sm:self-auto" onClick={() => openForm(null)}>Nova anotação</button>
              </>
            )}
          </>
        )}
      />

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      {view === 'connections' ? (
        <KnowledgeGraph
          notes={notes}
          onOpenNote={(id) => {
            const target = notes.find((n) => n.id === id);
            if (target) openForm(target);
          }}
          onCreateNote={(title) => setConfirmWiki(title)}
          onOpenLibrary={(id) => navigate(`/biblioteca?item=${encodeURIComponent(id)}`)}
        />
      ) : isDesktop ? (
        /* ------------------------- Mesa de trabalho (desktop) ------------------------- */
        <div className="grid items-start gap-4 lg:grid-cols-[290px_minmax(0,1fr)] 2xl:grid-cols-[290px_minmax(0,1fr)_300px]">
          <aside className="card sticky top-[88px] flex max-h-[calc(100vh-112px)] flex-col overflow-hidden" aria-label="Lista de anotações">
            <div className="space-y-2.5 border-b border-[var(--border)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Explorador</p>
                <span className="badge badge-neutral">{filtered.length}/{notes.length}</span>
              </div>
              <input
                className="input !min-h-9 !py-1.5 text-[13px]"
                placeholder="Buscar anotações..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Buscar anotações no explorador"
              />
              <div className="flex gap-2">
                <select className="input !min-h-8 !flex-1 !py-1 text-[11.5px]" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filtrar por categoria">
                  <option value="all">Todas as categorias</option>
                  {categories.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select className="input !min-h-8 !w-auto !py-1 text-[11.5px]" value={sort} onChange={(e) => setSort(e.target.value as SortMode)} aria-label="Ordenar anotações no explorador">
                  <option value="recent">Recentes</option>
                  <option value="created">Criadas</option>
                  <option value="title">A–Z</option>
                </select>
              </div>
              {tags.length > 0 && (
                <div className="flex max-h-[76px] flex-wrap gap-1 overflow-y-auto">
                  {tags.slice(0, 14).map(({ tag, count }) => (
                    <button
                      key={tag}
                      type="button"
                      className={cn('rounded-full border px-1.5 py-0.5 text-[10.5px] transition-colors', activeTag === tag ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]')}
                      aria-pressed={activeTag === tag}
                      onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                    >
                      #{tag} <span className="opacity-60">{count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {loading && notes.length === 0 ? (
                <div className="p-2" role="status" aria-label="Carregando"><SkeletonList rows={3} /></div>
              ) : filtered.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs leading-5 text-[var(--text-muted)]">
                  {notes.length === 0 ? 'Nenhuma anotação ainda. Crie a primeira para começar.' : 'Nada com esses filtros.'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {filtered.map((n) => {
                    const active = formOpen && editing?.id === n.id;
                    return (
                      <li key={n.id} className="flex items-start gap-1.5">
                        {selecting && (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={selected.has(n.id)}
                            aria-label={`Selecionar anotação ${n.title}`}
                            className="batch-check !mt-2.5"
                            onClick={(e) => toggleSelect(n.id, e.shiftKey)}
                          >
                            {selected.has(n.id) && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => (selecting ? toggleSelect(n.id, false) : openForm(n))}
                          aria-current={active ? 'true' : undefined}
                          className={cn(
                            'w-full rounded-[11px] border px-2.5 py-2 text-left transition-colors',
                            active ? 'border-[color-mix(in_srgb,var(--accent)_35%,var(--border))] bg-[var(--accent-muted)]' : 'border-transparent hover:border-[var(--border)] hover:bg-[var(--bg-muted)]',
                          )}
                        >
                          <span className="flex items-center gap-1.5">
                            {n.pinned && <span className="badge badge-ok !px-1.5 !py-0 !text-[9.5px]">Fixada</span>}
                            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{n.title}</span>
                          </span>
                          {n.content && <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-4 text-[var(--text-muted)]">{n.content}</span>}
                          <span className="mt-1 flex items-center gap-2 text-[10.5px] text-[var(--text-soft)]">
                            <span>{catLabel(n.category)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateBR(n.updatedAt.slice(0, 10))}</span>
                            {n.tags.length > 0 && <span className="truncate">· #{n.tags.slice(0, 2).join(' #')}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="border-t border-[var(--border)] p-2.5">
              <button type="button" className="btn-secondary w-full !min-h-9 !justify-start !text-xs" onClick={() => openForm(null)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Nova anotação
              </button>
            </div>
          </aside>

          <div className="min-w-0 space-y-4">
            {editorCard ?? (
              <section className="card p-5 md:p-6" aria-label="Mesa de anotações">
                {notes.length === 0 ? (
                  <div className="py-6 text-center">
                    <FilePlus2 className="mx-auto h-6 w-6 text-[var(--text-soft)]" aria-hidden="true" />
                    <h2 className="mt-2 text-lg font-semibold">Comece seu segundo cérebro</h2>
                    <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
                      Escreva uma ideia, um resumo de aula ou um plano. Use Markdown, conecte notas com <code className="md-inline-code">[[título]]</code> e veja tudo no mapa de conexões.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button className="btn-primary" onClick={() => openForm(null)}>Criar primeira anotação</button>
                      <button className="btn-secondary" onClick={() => changeView('connections')}>Ver mapa de conexões</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="section-title">Mesa de trabalho</p>
                        <h2 className="mt-1.5 text-lg font-semibold">Escolha uma anotação ou comece uma nova</h2>
                        <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
                          À esquerda ficam suas notas e filtros. Aqui abre o editor com pré-visualização, barra de formatação e backlinks.
                        </p>
                      </div>
                      <button className="btn-primary !min-h-9 !px-3 text-xs" onClick={() => openForm(null)}>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Nova
                      </button>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                        <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]">Anotações</p>
                        <p className="mt-1 text-2xl font-semibold">{notes.length}</p>
                        <p className="text-[11.5px] text-[var(--text-muted)]">{pinnedCount} fixada{pinnedCount === 1 ? '' : 's'}</p>
                      </div>
                      <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                        <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]">Tags</p>
                        <p className="mt-1 text-2xl font-semibold">{totalTags}</p>
                        <p className="truncate text-[11.5px] text-[var(--text-muted)]">{tags.slice(0, 3).map((t) => `#${t.tag}`).join(' ') || 'Sem tags ainda'}</p>
                      </div>
                      <button
                        type="button"
                        className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-left transition-colors hover:border-[var(--border-strong)]"
                        onClick={() => changeView('connections')}
                      >
                        <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em] text-[var(--text-soft)]"><Network className="h-3.5 w-3.5" aria-hidden="true" /> Conexões</p>
                        <p className="mt-1 text-2xl font-semibold">Mapa</p>
                        <p className="text-[11.5px] text-[var(--text-muted)]">Wikilinks, vínculos e biblioteca</p>
                      </button>
                    </div>
                    <div className="mt-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Abrir rapidamente</p>
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {filtered.slice(0, 6).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className="card-flat flex items-center gap-2 p-2.5 text-left text-sm transition-colors hover:border-[var(--border-strong)]"
                            onClick={() => openForm(n)}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{n.title}</span>
                              <span className="block truncate text-[11.5px] text-[var(--text-muted)]">{n.content.slice(0, 70) || catLabel(n.category)}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="mt-4 rounded-[12px] border border-dashed border-[var(--border)] px-3 py-2.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
                      Dicas de teclado: <kbd className="rounded border border-[var(--border)] px-1 py-0.5 text-[10px]">Ctrl</kbd>+<kbd className="rounded border border-[var(--border)] px-1 py-0.5 text-[10px]">B</kbd> negrito,
                      <kbd className="ml-1 rounded border border-[var(--border)] px-1 py-0.5 text-[10px]">Ctrl</kbd>+<kbd className="rounded border border-[var(--border)] px-1 py-0.5 text-[10px]">I</kbd> itálico,
                      <kbd className="ml-1 rounded border border-[var(--border)] px-1 py-0.5 text-[10px]">Ctrl</kbd>+<kbd className="rounded border border-[var(--border)] px-1 py-0.5 text-[10px]">S</kbd> salvar.
                      Digite <code className="md-inline-code">[[</code> para linkar outra anotação.
                    </p>
                  </>
                )}
              </section>
            )}
          </div>

          <aside className="sticky top-[88px] hidden max-h-[calc(100vh-112px)] space-y-4 overflow-y-auto pr-1 2xl:block" aria-label="Contexto da anotação">
            {formOpen && editing ? (
              <NoteBacklinksPanel note={editing} notes={notes} onOpen={(target) => openForm(target)} />
            ) : (
              <section className="card p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]"><Tags className="h-3.5 w-3.5" aria-hidden="true" /> Tags</p>
                {tags.length === 0 ? (
                  <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">As tags das anotações aparecem aqui para filtrar rápido.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {tags.map(({ tag, count }) => (
                      <button
                        key={tag}
                        type="button"
                        className={cn('rounded-full border px-2 py-0.5 text-[11px] transition-colors', activeTag === tag ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]')}
                        onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                      >
                        #{tag} <span className="opacity-60">{count}</span>
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-[11.5px] leading-5 text-[var(--text-muted)]">
                  O painel lateral mostra backlinks, menções e links de saída da nota aberta. Ele aparece em telas largas (a partir de 1536px).
                </p>
              </section>
            )}
          </aside>
        </div>
      ) : (
        /* ------------------------------ Celular / tablet ------------------------------ */
        <div className="space-y-6">
          {editorCard}
          {notes.length === 0 && !formOpen && (
            <div className="card p-8 text-center">
              <p className="text-base font-semibold">Nenhuma anotação ainda</p>
              <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
                Escreva uma ideia, um resumo de aula ou uma lista rápida. Você pode fixar o que precisar lembrar mais e conectar notas com [[título]].
              </p>
              <button className="btn-primary mt-4" onClick={() => openForm(null)}>Criar primeira anotação</button>
            </div>
          )}
          {notes.length > 0 && filterBar}
          {loading && notes.length === 0 && <div role="status" aria-label="Carregando"><SkeletonList rows={2} /></div>}
          {notes.length > 0 && filteredCards}
        </div>
      )}

      {view === 'notes' && trashSection}

      {selecting && (
        <BatchBar
          count={selected.size}
          total={filteredIds.length}
          noun={['anotação', 'anotações']}
          onSelectAll={selectAllVisible}
          onClear={() => { setSelected(new Set()); setAnchor(null); }}
          onExit={exitSelecting}
          busy={batchBusy}
          note={batchNote}
          onUndo={() => void handleBatchUndo()}
          onDismissNote={() => setBatchNote(null)}
        >
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchPin(true)} disabled={batchBusy || selected.size === 0}>
            <Pin className="h-3.5 w-3.5" aria-hidden="true" /> Fixar
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchPin(false)} disabled={batchBusy || selected.size === 0}>
            <PinOff className="h-3.5 w-3.5" aria-hidden="true" /> Desafixar
          </button>
          <select
            aria-label="Alterar categoria das anotações selecionadas"
            className="input !min-h-9 !w-auto !py-1 !text-xs"
            value=""
            disabled={batchBusy || selected.size === 0}
            onChange={(e) => { const value = e.target.value; if (value) void batchCategory(value); }}
          >
            <option value="">Categoria…</option>
            {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={batchExport} disabled={batchBusy || selected.size === 0}>
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> Exportar Markdown
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs text-[var(--danger)]" onClick={() => setBatchConfirmDelete(true)} disabled={batchBusy || selected.size === 0}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
          </button>
        </BatchBar>
      )}

      <ConfirmDialog
        open={batchConfirmDelete}
        tone="danger"
        title="Excluir anotações selecionadas?"
        description={`${selected.size} ${selected.size === 1 ? 'anotação vai' : 'anotações vão'} para a lixeira e os vínculos delas são removidos. Dá para restaurar as notas logo depois pelo botão “Desfazer”, mas os vínculos não voltam.`}
        confirmLabel="Excluir selecionadas"
        busy={batchBusy}
        onCancel={() => setBatchConfirmDelete(false)}
        onConfirm={() => void runBatchDelete()}
      />

      <ConfirmDialog
        open={!!pendingAction}
        title="Descartar alterações?"
        description={editing
          ? `Há mudanças não salvas em “${editing.title}”. Se continuar, elas serão perdidas.`
          : 'Há mudanças não salvas nesta anotação. Se continuar, elas serão perdidas.'}
        confirmLabel="Descartar e continuar"
        cancelLabel="Continuar editando"
        tone="danger"
        onConfirm={() => {
          const action = pendingAction?.run;
          setPendingAction(null);
          setFormDirty(false);
          action?.();
        }}
        onCancel={() => setPendingAction(null)}
      />

      <ConfirmDialog
        open={confirmDeleteEditor}
        title="Excluir esta anotação?"
        description={editing ? `“${editing.title}” vai para a lixeira e os vínculos dela são removidos. Dá para restaurar a nota depois, mas não os vínculos.` : undefined}
        confirmLabel="Excluir anotação"
        cancelLabel="Cancelar"
        tone="danger"
        onConfirm={() => { if (editing) void deleteNote(editing); }}
        onCancel={() => setConfirmDeleteEditor(false)}
      />

      <ConfirmDialog
        open={!!confirmWiki}
        title="Criar anotação?"
        description={confirmWiki ? `A anotação “${confirmWiki}” ainda não existe. Quer criá-la agora e abrir para edição?` : undefined}
        confirmLabel="Criar e abrir"
        cancelLabel="Agora não"
        busy={creatingWiki}
        onConfirm={() => void createFromWiki()}
        onCancel={() => { if (!creatingWiki) setConfirmWiki(null); }}
      />
    </div>
  );
}

/* ============================== Cartão (celular) ============================== */

function NoteCard({ note: n, active, confirming, onOpen, onTogglePinned, onRequestDelete, onCancelDelete, onConfirmDelete }: {
  note: Note;
  active: boolean;
  confirming: boolean;
  onOpen: () => void;
  onTogglePinned: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <article className={cn('card flex flex-col p-4 md:p-5', (n.pinned || active) && 'border-[color-mix(in_srgb,var(--accent)_35%,var(--border))]')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {n.pinned && <span className="badge badge-ok">Fixada</span>}
            <span className="badge badge-neutral">{catLabel(n.category)}</span>
          </div>
          <h3 className="mt-2 break-words text-[15px] font-semibold">{n.title}</h3>
        </div>
        <button
          className={cn('icon-btn h-10 w-10 shrink-0', n.pinned && 'border-[color-mix(in_srgb,var(--accent)_35%,var(--border))] text-[var(--accent)]')}
          aria-label={n.pinned ? `Desafixar ${n.title}` : `Fixar ${n.title}`}
          aria-pressed={n.pinned}
          onClick={onTogglePinned}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill={n.pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 17v5" /><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6Z" /></svg>
        </button>
      </div>

      {n.content && <p className="mt-2 line-clamp-5 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-muted)]">{n.content}</p>}

      {n.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {n.tags.map((t) => <span key={t} className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">#{t}</span>)}
        </div>
      )}

      <p className="mt-3 text-[11px] text-[var(--text-soft)]">Atualizada em {formatDateBR(n.updatedAt.slice(0, 10))}</p>

      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-[var(--border)] pt-3">
        <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={onOpen}>Editar</button>
        {confirming ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
            <span>Excluir? Dá para restaurar.</span>
            <button className="font-medium text-[var(--danger)] hover:underline" onClick={onConfirmDelete}>Sim</button>
            <button className="text-[var(--text-muted)] hover:underline" onClick={onCancelDelete}>Não</button>
          </span>
        ) : (
          <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={onRequestDelete}>Excluir</button>
        )}
      </div>
    </article>
  );
}

/* ============================== Backlinks ============================== */

function NoteBacklinksPanel({ note, notes, onOpen }: { note: Note; notes: Note[]; onOpen: (note: Note) => void }) {
  const backlinks = useMemo(() => noteBacklinks(note, notes), [note, notes]);
  const wiki = backlinks.filter((b) => b.via === 'wiki');
  const mentions = backlinks.filter((b) => b.via === 'mention');
  return (
    <section className="card p-4" aria-label="Backlinks da anotação">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Backlinks
        <span className="ml-auto rounded-full bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-[var(--text-muted)]">{backlinks.length}</span>
      </p>
      {backlinks.length === 0 ? (
        <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
          Nenhuma anotação cita esta ainda. Escreva <code className="md-inline-code">[[{note.title}]]</code> em outra nota para criar um backlink.
        </p>
      ) : (
        <>
          {wiki.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {wiki.map(({ note: other }) => (
                <li key={`wiki:${other.id}`}>
                  <button
                    type="button"
                    className="card-flat flex w-full items-start gap-2 p-2.5 text-left text-sm transition-colors hover:border-[var(--border-strong)]"
                    onClick={() => onOpen(other)}
                  >
                    <Network className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ok)]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{other.title}</span>
                      <span className="block truncate text-[11.5px] text-[var(--text-muted)]">cita com [[link]]</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {mentions.length > 0 && (
            <>
              <p className="mt-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-soft)]">Menções no texto</p>
              <ul className="mt-1.5 space-y-1.5">
                {mentions.slice(0, 6).map(({ note: other }) => (
                  <li key={`mention:${other.id}`}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-2 rounded-[10px] px-2 py-1.5 text-left text-sm transition-colors hover:bg-[var(--bg-muted)]"
                      onClick={() => onOpen(other)}
                    >
                      <X className="mt-1 h-3 w-3 shrink-0 text-[var(--warn)]" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{other.title}</span>
                        <span className="block truncate text-[11.5px] text-[var(--text-muted)]">menciona no conteúdo</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

/* ============================== Editor ============================== */

interface NoteEditorProps {
  initial: Note | null;
  notes: Note[];
  onCancel: () => void;
  onSubmit: (i: NoteInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onWikiClick: (title: string, exists: boolean) => void;
}

function NoteEditor({ initial, notes, onCancel, onSubmit, onDirtyChange, onWikiClick }: NoteEditorProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'personal');
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '');
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<EditorMode>(readEditorMode);
  const [wikiState, setWikiState] = useState<{ index: number; items: Note[] } | null>(null);

  const isWide = useMediaQuery('(min-width: 1280px)');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const titles = useMemo(() => normalizedTitles(notes), [notes]);

  const dirty = title !== (initial?.title ?? '') || content !== (initial?.content ?? '')
    || category !== (initial?.category ?? 'personal') || tags !== (initial?.tags.join(', ') ?? '')
    || pinned !== (initial?.pinned ?? false);
  useUnsavedChanges(dirty && !submitting);
  useEffect(() => { onDirtyChange?.(dirty && !submitting); }, [dirty, submitting, onDirtyChange]);
  useEffect(() => {
    try { localStorage.setItem(EDITOR_MODE_KEY, mode); } catch { /* ignora */ }
  }, [mode]);

  const applyEdit = (edit: TextEdit) => {
    setContent(edit.value);
    window.requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(edit.selectionStart, edit.selectionEnd);
    });
  };

  const withTextarea = (fn: (value: string, start: number, end: number) => TextEdit) => {
    const ta = textareaRef.current;
    if (!ta) return;
    applyEdit(fn(ta.value, ta.selectionStart, ta.selectionEnd));
  };

  const wrap = (before: string, after = before) => withTextarea((value, start, end) => wrapSelection(value, start, end, before, after));
  const prefix = (mark: string) => withTextarea((value, start, end) => toggleLinePrefix(value, start, end, mark));

  const insertLink = () => withTextarea((value, start, end) => {
    const target = value.slice(start, end) || 'texto';
    const url = 'https://';
    const insertion = `[${target}](${url})`;
    const next = value.slice(0, start) + insertion + value.slice(end);
    const urlStart = start + target.length + 3;
    return { value: next, selectionStart: urlStart, selectionEnd: urlStart + url.length };
  });

  const insertRule = () => withTextarea((value, start, end) => {
    const insertion = `${start > 0 && value[start - 1] !== '\n' ? '\n' : ''}---\n`;
    const next = value.slice(0, start) + insertion + value.slice(end);
    const cursor = start + insertion.length;
    return { value: next, selectionStart: cursor, selectionEnd: cursor };
  });

  const insertCodeBlock = () => withTextarea((value, start, end) => {
    const selected = value.slice(start, end);
    const before = `${start > 0 && value[start - 1] !== '\n' ? '\n' : ''}\`\`\`\n`;
    const insertion = `${before}${selected}${selected ? '\n' : ''}\`\`\`\n`;
    const next = value.slice(0, start) + insertion + value.slice(end);
    const innerStart = start + before.length;
    return { value: next, selectionStart: innerStart, selectionEnd: innerStart + selected.length };
  });

  const tools: Array<{ id: string; label: string; icon: typeof Bold; run: () => void }> = [
    { id: 'bold', label: 'Negrito (Ctrl+B)', icon: Bold, run: () => wrap('**') },
    { id: 'italic', label: 'Itálico (Ctrl+I)', icon: Italic, run: () => wrap('*') },
    { id: 'heading', label: 'Título', icon: Heading2, run: () => prefix('## ') },
    { id: 'ul', label: 'Lista', icon: List, run: () => prefix('- ') },
    { id: 'task', label: 'Lista de tarefas', icon: ListChecks, run: () => prefix('- [ ] ') },
    { id: 'quote', label: 'Citação', icon: Quote, run: () => prefix('> ') },
    { id: 'code', label: 'Código inline (Ctrl+E)', icon: Code2, run: () => wrap('`') },
    { id: 'codeblock', label: 'Bloco de código', icon: Code, run: insertCodeBlock },
    { id: 'link', label: 'Link', icon: Link2, run: insertLink },
    { id: 'hr', label: 'Separador', icon: Minus, run: insertRule },
  ];

  const handleContentChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    setContent(value);
    const caret = event.target.selectionStart ?? value.length;
    const open = getWikiQuery(value, caret);
    if (!open) { setWikiState(null); return; }
    const items = wikiSuggestions(notes, open.query, initial?.id, 6);
    setWikiState(items.length > 0 ? { index: 0, items } : null);
  };

  const insertWiki = (note: Note) => {
    const ta = textareaRef.current;
    if (!ta) return;
    applyEdit(completeWikiLink(ta.value, ta.selectionStart ?? ta.value.length, note.title));
    setWikiState(null);
  };

  const onTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 'b') { event.preventDefault(); wrap('**'); return; }
    if (mod && key === 'i') { event.preventDefault(); wrap('*'); return; }
    if (mod && key === 'e') { event.preventDefault(); wrap('`'); return; }
    if (!wikiState) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); setWikiState({ ...wikiState, index: (wikiState.index + 1) % wikiState.items.length }); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setWikiState({ ...wikiState, index: (wikiState.index - 1 + wikiState.items.length) % wikiState.items.length }); }
    else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      const pick = wikiState.items[wikiState.index];
      if (pick) insertWiki(pick);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setWikiState(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Dê um título para a anotação.'); return; }
    setError(null);
    setSubmitting(true);
    setWikiState(null);
    try {
      const tagList = tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean).slice(0, 12);
      await onSubmit({ title: title.trim(), content, category, tags: Array.from(new Set(tagList)), pinned });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a anotação.');
    } finally {
      setSubmitting(false);
    }
  };

  const showEditor = mode !== 'preview';
  const showPreview = mode === 'preview' || (mode === 'split' && isWide);
  const split = mode === 'split' && isWide;

  return (
    <form ref={formRef} className="space-y-4" onSubmit={submit} onKeyDown={(event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    }}>
      <div>
        <label className="label" htmlFor="nt-title">Título *</label>
        <input id="nt-title" className="input !text-[15px] !font-medium" placeholder="Ex.: Ideia para o trabalho de história" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="nt-cat">Categoria</label>
          <select id="nt-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="nt-tags">Tags (separe por vírgula)</label>
          <input id="nt-tags" className="input" placeholder="Ex.: escola, resumo" value={tags} onChange={(e) => setTags(e.target.value)} />
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label className="label !mb-0" htmlFor="nt-content">Conteúdo</label>
          <div className="flex items-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5" role="group" aria-label="Modo do editor">
            <button type="button" className={cn('inline-flex min-h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium', mode === 'write' ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]')} aria-pressed={mode === 'write'} onClick={() => setMode('write')}>
              <Pencil className="h-3 w-3" aria-hidden="true" /> Escrever
            </button>
            {isWide && (
              <button type="button" className={cn('inline-flex min-h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium', mode === 'split' ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]')} aria-pressed={mode === 'split'} onClick={() => setMode('split')}>
                <Columns2 className="h-3 w-3" aria-hidden="true" /> Dividir
              </button>
            )}
            <button type="button" className={cn('inline-flex min-h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium', mode === 'preview' ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]')} aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>
              <Eye className="h-3 w-3" aria-hidden="true" /> Ler
            </button>
          </div>
        </div>

        {showEditor && (
          <div className="mb-2 flex flex-wrap items-center gap-0.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1" role="toolbar" aria-label="Formatação da anotação">
            {tools.map((tool, index) => (
              <span key={tool.id} className="contents">
                {(index === 3 || index === 6 || index === 9) && <span className="mx-0.5 h-5 w-px bg-[var(--border)]" aria-hidden="true" />}
                <button
                  type="button"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text)]"
                  title={tool.label}
                  aria-label={tool.label}
                  onClick={tool.run}
                >
                  <tool.icon className="h-4 w-4" aria-hidden="true" />
                </button>
              </span>
            ))}
            <span className="ml-auto hidden pr-1 text-[10.5px] text-[var(--text-soft)] sm:inline">Markdown · [[link]]</span>
          </div>
        )}

        <div className={cn('grid gap-3', split && 'xl:grid-cols-2')}>
          {showEditor && (
            <div className="relative min-w-0">
              <textarea
                ref={textareaRef}
                id="nt-content"
                className="input min-h-[260px] w-full resize-y py-3 leading-6 lg:min-h-[360px]"
                placeholder="Escreva livremente... Use ## título, - listas, **negrito**, `código` e [[outra anotação]] para conectar."
                value={content}
                onChange={handleContentChange}
                onKeyDown={onTextareaKeyDown}
                onBlur={() => { window.setTimeout(() => setWikiState(null), 120); }}
                maxLength={20000}
                spellCheck
              />
              {wikiState && wikiState.items.length > 0 && (
                <div className="absolute left-2 top-full z-20 mt-1 w-[min(320px,calc(100%-1rem))] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--bg-elev)] shadow-[0_18px_50px_-18px_rgba(0,0,0,0.45)]" role="listbox" aria-label="Sugestões de anotação para linkar">
                  <p className="border-b border-[var(--border)] px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-soft)]">Linkar anotação</p>
                  {wikiState.items.map((note, index) => (
                    <button
                      key={note.id}
                      type="button"
                      role="option"
                      aria-selected={index === wikiState.index}
                      className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-[13px]', index === wikiState.index ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'hover:bg-[var(--bg-muted)]')}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setWikiState({ ...wikiState, index })}
                      onClick={() => insertWiki(note)}
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium">{note.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {showPreview && (
            <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-soft)]">Pré-visualização</p>
                <p className="text-[10.5px] text-[var(--text-soft)]">{content.trim() ? `${content.trim().split(/\s+/).length} palavras` : 'vazia'}</p>
              </div>
              <div className="max-h-[520px] min-h-[220px] overflow-y-auto p-4">
                <MarkdownView content={content} existingTitles={titles} onWikiClick={onWikiClick} />
              </div>
            </div>
          )}
        </div>
        {showEditor && (
          <p className="mt-1.5 text-[11px] leading-4 text-[var(--text-soft)]">
            Digite <code className="md-inline-code">[[</code> para autocompletar outra anotação. Ctrl+B negrito, Ctrl+I itálico, Ctrl+S salva.
          </p>
        )}
      </div>

      <label className="flex cursor-pointer items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3.5 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
        <span>Fixar no topo da lista</span>
      </label>
      {error && <p className="text-xs text-[var(--danger)]" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Salvar anotação'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
        {dirty && !submitting && <span className="self-center text-[11.5px] text-[var(--warn)]">Alterações não salvas</span>}
      </div>
    </form>
  );
}
