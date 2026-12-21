import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen, Check, Download, ExternalLink, FileDown, FileText, FolderOpen, Image as ImageIcon, Link2, Loader2, Pencil, Plus, Search,
  Share2, SquareCheck, Star, Tag, Trash2, Upload, X,
} from 'lucide-react';
import { PageHeader, Modal, ConfirmDialog } from '@/components/ui';
import { BatchBar } from '@/components/BatchBar';
import {
  describeBatchOutcome, exportSelectedLibrary, isBatchComplete, pruneSelection, runBatch, selectRange, toggleId,
} from '@/services/batch';
import { downloadTextFile } from '@/services/dataTransfer';
import { ImageEditor } from '@/features/library/ImageEditor';
import {
  LIBRARY_KIND_PT, LINK_TARGET_PT, addLink, createLibraryItem, deleteLibraryItem, downloadLibraryFile, listFolders,
  listLibrary, listLinks, normalizeTags, openLibraryFile, removeLink, toggleLibraryFavorite, updateLibraryItem,
  type ItemLink, type LibraryItem, type LibraryKind, type LibraryLinkTarget,
} from '@/services/library';
import { loadLinkCandidates } from '@/services/links';
import { MAX_FILE_BYTES, MAX_TOTAL_BYTES, fileUsage, putFile } from '@/services/fileStore';
import { formatBytes } from '@/utils/bytes';
import { cn, todayISO } from '@/utils/date';

const KINDS: LibraryKind[] = ['link', 'note', 'file', 'pdf', 'image'];
const TARGETS: LibraryLinkTarget[] = ['task', 'event', 'subject', 'project', 'assignment', 'leisure', 'note'];

const KIND_ICON: Record<LibraryKind, typeof Link2> = {
  link: Link2,
  note: FileText,
  file: Upload,
  pdf: BookOpen,
  image: ImageIcon,
};

type Candidate = Awaited<ReturnType<typeof loadLinkCandidates>>[number];

export function LibraryPage() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [usage, setUsage] = useState<{ count: number; bytes: number }>({ count: 0, bytes: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | LibraryKind>('all');
  const [folder, setFolder] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [newKind, setNewKind] = useState<'link' | 'note' | 'file'>('link');
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newFolder, setNewFolder] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const [detail, setDetail] = useState<LibraryItem | null>(null);
  const [detailLinks, setDetailLinks] = useState<ItemLink[]>([]);
  const [targetType, setTargetType] = useState<LibraryLinkTarget>('task');
  const [targetQuery, setTargetQuery] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<LibraryItem | null>(null);

  /* ------------------------- operações em lote ------------------------- */
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNote, setBatchNote] = useState<{ tone: 'ok' | 'danger' | 'info'; text: string } | null>(null);
  const [batchConfirmDelete, setBatchConfirmDelete] = useState(false);
  const [editorItem, setEditorItem] = useState<LibraryItem | null>(null);

  const reload = useCallback(async () => {
    try {
      const [list, folderList, used] = await Promise.all([listLibrary(), listFolders(), fileUsage()]);
      setItems(list);
      setFolders(folderList);
      setUsage(used);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a biblioteca.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  useEffect(() => {
    if (!detail) return;
    void listLinks(detail.id).then(setDetailLinks).catch(() => setDetailLinks([]));
  }, [detail]);

  useEffect(() => {
    if (!detail) return;
    setCandidates([]);
    setTargetQuery('');
    void loadLinkCandidates(targetType).then(setCandidates).catch(() => setCandidates([]));
  }, [detail, targetType]);

  // Acesso direto vindo de um backlink (/biblioteca?item=ID): abre o detalhe.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const itemId = searchParams.get('item');
    if (!itemId || items.length === 0) return;
    const target = items.find((entry) => entry.id === itemId);
    if (target) { setDetail(target); setError(null); setFeedback(null); }
    setSearchParams({}, { replace: true });
  }, [searchParams, items, setSearchParams]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      if (kind !== 'all' && item.kind !== kind) return false;
      if (folder !== 'all' && item.folder !== folder) return false;
      if (onlyFavorites && !item.favorite) return false;
      if (!term) return true;
      return `${item.title} ${item.description} ${item.url} ${item.note} ${item.folder} ${item.tags.join(' ')}`.toLowerCase().includes(term);
    });
  }, [items, kind, folder, onlyFavorites, query]);

  const filteredIds = useMemo(() => filtered.map((item) => item.id), [filtered]);
  const selectedItems = useMemo(() => items.filter((item) => selected.has(item.id)), [items, selected]);
  useEffect(() => {
    setSelected((prev) => {
      const next = pruneSelection(prev, items.map((item) => item.id));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const startSelecting = () => { setSelecting(true); setSelected(new Set()); setAnchor(null); setBatchNote(null); setError(null); };
  const exitSelecting = () => { setSelecting(false); setSelected(new Set()); setAnchor(null); setBatchNote(null); };
  const toggleSelect = (id: string, extend: boolean) => {
    setSelected((prev) => (extend ? selectRange(filteredIds, anchor, id, prev) : toggleId(prev, id)));
    setAnchor(id);
  };

  const runLibraryBatch = async (verb: string, participle: string, action: (item: LibraryItem) => Promise<void>) => {
    const targets = selectedItems;
    if (targets.length === 0) return null;
    setBatchBusy(true); setBatchNote(null); setError(null);
    const byId = new Map(targets.map((item) => [item.id, item] as const));
    const outcome = await runBatch(targets.map((item) => item.id), async (id) => {
      const item = byId.get(id);
      if (!item) throw new Error('Item não encontrado.');
      await action(item);
    });
    await reload();
    setBatchNote({ tone: outcome.failed.length ? 'danger' : 'ok', text: describeBatchOutcome(outcome, verb, participle, 'item', 'itens') });
    if (isBatchComplete(outcome)) setSelected(new Set());
    setBatchBusy(false);
    return outcome;
  };

  const batchFavorite = async (favorite: boolean) => {
    await runLibraryBatch(favorite ? 'favoritar' : 'desfavoritar', favorite ? 'favoritado(s)' : 'desfavoritado(s)', async (item) => {
      if (item.favorite === favorite) return;
      await toggleLibraryFavorite(item.id);
    });
  };

  const batchMove = async (nextFolder: string) => {
    await runLibraryBatch('mover', 'movido(s)', async (item) => {
      if (item.folder === nextFolder) return;
      await updateLibraryItem(item.id, { folder: nextFolder });
    });
  };

  const batchTag = async () => {
    const raw = typeof window !== 'undefined' && typeof window.prompt === 'function'
      ? window.prompt('Etiquetas para os itens selecionados (separadas por vírgula). As etiquetas atuais serão substituídas:', '')
      : null;
    if (raw === null) return;
    const tags = normalizeTags(raw);
    await runLibraryBatch('etiquetar', 'etiquetado(s)', async (item) => { await updateLibraryItem(item.id, { tags }); });
  };

  const batchExport = (format: 'json' | 'md') => {
    const targets = selectedItems;
    if (targets.length === 0) return;
    const bundle = exportSelectedLibrary(targets.map((item) => ({
      id: item.id, title: item.title, kind: item.kind, url: item.url, note: item.note, description: item.description,
      folder: item.folder, tags: item.tags, ...(item.fileName ? { fileName: item.fileName } : {}),
    })));
    if (format === 'json') downloadTextFile(bundle.filenameJson, bundle.json, 'application/json;charset=utf-8');
    else downloadTextFile(bundle.filenameMarkdown, bundle.markdown, 'text/markdown;charset=utf-8');
    setBatchNote({
      tone: 'ok',
      text: `Arquivo “${format === 'json' ? bundle.filenameJson : bundle.filenameMarkdown}” baixado com ${bundle.count} item(ns). ${format === 'json' ? 'O índice não inclui os bytes dos arquivos.' : 'O Markdown traz título, metadados e texto de cada item.'}`,
    });
  };

  const runBatchDelete = async () => {
    setBatchConfirmDelete(false);
    const outcome = await runLibraryBatch('excluir', 'excluído(s)', async (item) => { await deleteLibraryItem(item); });
    if (outcome && outcome.succeeded.length > 0 && detail && outcome.succeeded.includes(detail.id)) setDetail(null);
  };

  const visibleCandidates = useMemo(() => {
    const term = targetQuery.trim().toLowerCase();
    const list = term ? candidates.filter((candidate) => candidate.label.toLowerCase().includes(term)) : candidates;
    return list.slice(0, 8);
  }, [candidates, targetQuery]);

  const saveNew = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      let fileMeta: { key: string; name: string; type: string; size: number } | undefined;
      if (newKind === 'file') {
        if (!newFile) throw new Error('Escolha um arquivo.');
        const stored = await putFile(newFile);
        fileMeta = { key: stored.key, name: stored.name, type: stored.type, size: stored.size };
      }
      await createLibraryItem({
        title: newTitle || (newFile?.name ?? ''),
        kind: newKind === 'note' ? 'note' : newKind === 'file' ? 'file' : 'link',
        url: newKind === 'link' ? newUrl : '',
        note: newKind === 'note' ? newNote : '',
        folder: newFolder,
        tags: normalizeTags(newTags),
        file: fileMeta,
      });
      setFeedback('Item guardado na biblioteca.');
      setAddOpen(false);
      setNewTitle(''); setNewUrl(''); setNewNote(''); setNewFolder(''); setNewTags(''); setNewFile(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  const openDetail = (item: LibraryItem) => {
    setDetail(item);
    setError(null);
    setFeedback(null);
  };

  const openFile = async (item: LibraryItem) => {
    try {
      const url = await openLibraryFile(item);
      window.open(url, '_blank', 'noopener');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir o arquivo.');
    }
  };

  const share = async (item: LibraryItem) => {
    const text = [item.title, item.description, item.url, item.note.slice(0, 300)].filter(Boolean).join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text, url: item.url || undefined });
        return;
      }
      await navigator.clipboard.writeText(text);
      setFeedback('Texto copiado para compartilhar.');
    } catch {
      setFeedback('Compartilhamento cancelado.');
    }
  };

  const addRelation = async (candidate: Candidate) => {
    if (!detail) return;
    await addLink({ itemId: detail.id, targetType, targetId: candidate.id, targetLabel: candidate.label });
    setDetailLinks(await listLinks(detail.id));
    setTargetQuery('');
    setFeedback(`Vinculado a ${LINK_TARGET_PT[targetType].toLowerCase()}.`);
  };

  const exportJson = () => {
    const payload = { kind: 'central-rotina-library', version: 1, exportedAt: new Date().toISOString(), items };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `biblioteca-${todayISO()}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Biblioteca"
        title="Biblioteca"
        description="Links, anotações e arquivos em um só lugar, com pastas, etiquetas, favoritos e vínculos com disciplinas, projetos, tarefas e eventos."
        actions={(
          <>
            {!selecting ? (
              <button className="btn-secondary" onClick={startSelecting} disabled={filtered.length === 0}>
                <SquareCheck className="h-4 w-4" aria-hidden="true" /> Selecionar
              </button>
            ) : (
              <button className="btn-secondary" onClick={exitSelecting} aria-pressed="true">Sair da seleção</button>
            )}
            <button className="btn-secondary" onClick={exportJson} disabled={items.length === 0}>
              <Download className="h-4 w-4" aria-hidden="true" /> Exportar índice
            </button>
            <button className="btn-primary" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Novo item
            </button>
          </>
        )}
      />

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}
      {feedback && <p className="text-sm text-[var(--ok)]" role="status">{feedback}</p>}

      <section className="card flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" aria-hidden="true" />
          <input className="input !pl-9" placeholder="Buscar por título, etiqueta, texto…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar na biblioteca" />
        </div>
        <select className="input !w-auto" value={kind} onChange={(e) => setKind(e.target.value as 'all' | LibraryKind)} aria-label="Tipo">
          <option value="all">Todos os tipos</option>
          {KINDS.map((item) => <option key={item} value={item}>{LIBRARY_KIND_PT[item]}</option>)}
        </select>
        <select className="input !w-auto" value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="Pasta">
          <option value="all">Todas as pastas</option>
          {folders.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <button className={cn('chip !min-h-9 !px-3 !text-xs', onlyFavorites && 'chip-active')} aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites((v) => !v)}>
          <Star className={cn('h-3.5 w-3.5', onlyFavorites && 'fill-current')} aria-hidden="true" /> Favoritos
        </button>
      </section>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando biblioteca…</p>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">{items.length === 0 ? 'Sua biblioteca está vazia' : 'Nada neste filtro'}</p>
          <p className="max-w-md text-sm text-[var(--text-muted)]">
            {items.length === 0
              ? 'Guarde PDFs, fotos, links e anotações. Arquivos ficam neste aparelho (até 25 MB cada, 200 MB no total).'
              : 'Troque o filtro ou limpe a busca.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const Icon = KIND_ICON[item.kind];
            return (
              <div key={item.id} className="flex items-start gap-2">
                {selecting && (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={selected.has(item.id)}
                    aria-label={`Selecionar item ${item.title}`}
                    className="batch-check"
                    onClick={(e) => toggleSelect(item.id, e.shiftKey)}
                  >
                    {selected.has(item.id) && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                  </button>
                )}
              <article className={cn('card flex min-w-0 flex-1 flex-col p-4', selecting && selected.has(item.id) && 'border-[color-mix(in_srgb,var(--accent)_40%,var(--border))]')}>
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="flex min-w-0 items-start gap-2 text-left" onClick={() => (selecting ? toggleSelect(item.id, false) : openDetail(item))}>
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-medium">{item.title}</span>
                      <span className="block truncate text-[11.5px] text-[var(--text-muted)]">
                        {LIBRARY_KIND_PT[item.kind]}{item.folder ? ` · ${item.folder}` : ''}{item.fileSize ? ` · ${formatBytes(item.fileSize)}` : ''}
                      </span>
                    </span>
                  </button>
                  <button className="icon-btn !h-8 !w-8" onClick={() => void toggleLibraryFavorite(item.id).then(reload)} aria-label={item.favorite ? 'Remover dos favoritos' : 'Favoritar'}>
                    <Star className={cn('h-4 w-4', item.favorite ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
                  </button>
                </div>
                {item.description && <p className="mt-2 line-clamp-2 text-[12px] leading-5 text-[var(--text-muted)]">{item.description}</p>}
                {item.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.tags.slice(0, 4).map((tag) => <span key={tag} className="badge badge-neutral !text-[10px]">{tag}</span>)}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {item.kind === 'link' && item.url && (
                    <a className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" href={item.url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Abrir
                    </a>
                  )}
                  {(item.kind === 'file' || item.kind === 'pdf' || item.kind === 'image') && (
                    <>
                      <button className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void openFile(item)}>Visualizar</button>
                      {item.kind === 'image' && item.fileKey && (
                        <button className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => setEditorItem(item)}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Editar imagem
                        </button>
                      )}
                      <button className="btn-ghost !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void downloadLibraryFile(item)}><Download className="h-3.5 w-3.5" aria-hidden="true" /> Baixar</button>
                    </>
                  )}
                  <button className="btn-ghost !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void share(item)}><Share2 className="h-3.5 w-3.5" aria-hidden="true" /> Compartilhar</button>
                  <button className="icon-btn ml-auto !h-8 !w-8 text-[var(--danger)]" onClick={() => setConfirmDelete(item)} aria-label={`Excluir ${item.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                </div>
              </article>
              </div>
            );
          })}
        </div>
      )}

      {selecting && (
        <BatchBar
          count={selected.size}
          total={filteredIds.length}
          noun={['item', 'itens']}
          onSelectAll={() => setSelected(new Set(filteredIds))}
          onClear={() => { setSelected(new Set()); setAnchor(null); }}
          onExit={exitSelecting}
          busy={batchBusy}
          note={batchNote}
          onDismissNote={() => setBatchNote(null)}
        >
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchFavorite(true)} disabled={batchBusy || selected.size === 0}>
            <Star className="h-3.5 w-3.5" aria-hidden="true" /> Favoritar
          </button>
          <select
            aria-label="Mover itens selecionados para uma pasta"
            className="input !min-h-9 !w-auto !py-1 !text-xs"
            value=""
            disabled={batchBusy || selected.size === 0 || folders.length === 0}
            onChange={(e) => { const value = e.target.value; if (value) void batchMove(value); }}
          >
            <option value="">Mover para…</option>
            {folders.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchTag()} disabled={batchBusy || selected.size === 0}>
            <Tag className="h-3.5 w-3.5" aria-hidden="true" /> Etiquetar
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => batchExport('json')} disabled={batchBusy || selected.size === 0}>
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> JSON
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => batchExport('md')} disabled={batchBusy || selected.size === 0}>
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> Markdown
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs text-[var(--danger)]" onClick={() => setBatchConfirmDelete(true)} disabled={batchBusy || selected.size === 0}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
          </button>
        </BatchBar>
      )}

      <ConfirmDialog
        open={batchConfirmDelete}
        tone="danger"
        title="Excluir itens selecionados?"
        description={`${selected.size} ${selected.size === 1 ? 'item sai' : 'itens saem'} da biblioteca. Arquivos vinculados são removidos deste aparelho e os vínculos deixam de existir. Não há lixeira para a biblioteca: esta ação não pode ser desfeita.`}
        confirmLabel="Excluir selecionados"
        busy={batchBusy}
        onCancel={() => setBatchConfirmDelete(false)}
        onConfirm={() => void runBatchDelete()}
      />

      <p className="text-[11.5px] text-[var(--text-muted)]">
        Arquivos neste aparelho: <strong>{trimmedBytes(usage.bytes)}</strong> em {usage.count} arquivo(s) · limite {formatBytes(MAX_TOTAL_BYTES)} (por arquivo, {formatBytes(MAX_FILE_BYTES)}).
        O backup JSON leva o índice e os vínculos; os arquivos precisam ser baixados um a um. Nada é enviado para fora.
      </p>

      {/* ----------------------------- Novo item ----------------------------- */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Novo item" description="Escolha o tipo; dá para mudar depois.">
        <form onSubmit={(e) => void saveNew(e)} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(['link', 'note', 'file'] as const).map((value) => (
              <button key={value} type="button" className={cn('chip !min-h-8 !px-3 !text-xs', newKind === value && 'chip-active')} aria-pressed={newKind === value} onClick={() => setNewKind(value)}>
                {value === 'link' ? 'Link' : value === 'note' ? 'Anotação' : 'Arquivo'}
              </button>
            ))}
          </div>
          <label className="block text-sm"><span className="mb-1 block font-medium">Título</span>
            <input className="input" value={newTitle} maxLength={160} onChange={(e) => setNewTitle(e.target.value)} placeholder={newKind === 'file' ? 'Opcional, usa o nome do arquivo' : 'Ex.: Resumo de cálculo'} />
          </label>
          {newKind === 'link' && (
            <label className="block text-sm"><span className="mb-1 block font-medium">Link</span>
              <input className="input" value={newUrl} maxLength={800} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://…" />
            </label>
          )}
          {newKind === 'note' && (
            <label className="block text-sm"><span className="mb-1 block font-medium">Texto</span>
              <textarea className="input min-h-[120px]" value={newNote} onChange={(e) => setNewNote(e.target.value)} maxLength={20000} />
            </label>
          )}
          {newKind === 'file' && (
            <div className="rounded-[13px] border border-dashed border-[var(--border)] p-3 text-sm">
              <input type="file" onChange={(e) => setNewFile(e.target.files?.[0] ?? null)} aria-label="Escolher arquivo" />
              <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">Até 25 MB por arquivo · PDF, imagem, documento ou qualquer outro tipo.</p>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm"><span className="mb-1 block font-medium">Pasta (opcional)</span>
              <input className="input" value={newFolder} maxLength={60} onChange={(e) => setNewFolder(e.target.value)} placeholder="Ex.: Faculdade" list="library-folders" />
              <datalist id="library-folders">{folders.map((name) => <option key={name} value={name} />)}</datalist>
            </label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Etiquetas (vírgula)</span>
              <input className="input" value={newTags} maxLength={120} onChange={(e) => setNewTags(e.target.value)} placeholder="prova, resumo" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setAddOpen(false)}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />} Guardar
            </button>
          </div>
        </form>
      </Modal>

      {/* ----------------------------- Detalhe ----------------------------- */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.title ?? 'Item'} description={detail ? `${LIBRARY_KIND_PT[detail.kind]}${detail.folder ? ` · ${detail.folder}` : ''}` : undefined}>
        {detail && (
          <div className="space-y-3">
            {detail.description && <p className="text-[13px] leading-5 text-[var(--text-muted)]">{detail.description}</p>}
            {detail.kind === 'note' ? (
              <div className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-[13px] leading-5">{detail.note || 'Sem texto.'}</div>
            ) : detail.url ? (
              <a href={detail.url} target="_blank" rel="noreferrer" className="block truncate text-[12.5px] text-[var(--accent)] hover:underline">{detail.url}</a>
            ) : null}

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block text-sm"><span className="mb-1 block font-medium">Pasta</span>
                <input className="input" defaultValue={detail.folder} maxLength={60} onBlur={(e) => void updateLibraryItem(detail.id, { folder: e.target.value }).then(reload)} />
              </label>
              <label className="block text-sm"><span className="mb-1 block font-medium">Etiquetas</span>
                <input className="input" defaultValue={detail.tags.join(', ')} maxLength={120} onBlur={(e) => void updateLibraryItem(detail.id, { tags: normalizeTags(e.target.value) }).then(reload)} />
              </label>
            </div>

            <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
              <p className="flex items-center gap-1.5 text-[12.5px] font-medium"><Tag className="h-3.5 w-3.5" aria-hidden="true" /> Relacionado a</p>
              {detailLinks.length === 0 ? (
                <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">Nenhum vínculo ainda. Ligue este item a uma tarefa, projeto ou disciplina.</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {detailLinks.map((link) => (
                    <li key={link.id} className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="min-w-0 truncate"><span className="text-[var(--text-muted)]">{LINK_TARGET_PT[link.targetType]}: </span>{link.targetLabel}</span>
                      <button className="icon-btn !h-6 !w-6 text-[var(--text-soft)]" onClick={() => void removeLink(link.id).then(async () => setDetailLinks(await listLinks(detail.id)))} aria-label="Remover vínculo"><X className="h-3 w-3" aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <select className="input !w-auto !min-h-8 !py-1 !text-xs" value={targetType} onChange={(e) => setTargetType(e.target.value as LibraryLinkTarget)} aria-label="Tipo de vínculo">
                  {TARGETS.map((target) => <option key={target} value={target}>{LINK_TARGET_PT[target]}</option>)}
                </select>
                <input className="input !min-h-8 flex-1 !py-1 !text-xs" placeholder={`Buscar ${LINK_TARGET_PT[targetType].toLowerCase()}…`} value={targetQuery} onChange={(e) => setTargetQuery(e.target.value)} aria-label="Buscar para vincular" />
              </div>
              {visibleCandidates.length > 0 && (
                <ul className="mt-1.5 max-h-32 space-y-1 overflow-y-auto">
                  {visibleCandidates.map((candidate) => (
                    <li key={candidate.id}>
                      <button className="w-full truncate rounded-lg border border-[var(--border)] px-2 py-1 text-left text-[11.5px] hover:border-[var(--border-strong)]" onClick={() => void addRelation(candidate)}>
                        + {candidate.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn-secondary" onClick={() => { setDetail(null); setConfirmDelete(detail); }}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Excluir
              </button>
              <button className="btn-primary" onClick={() => setDetail(null)}>Fechar</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Excluir item?"
        description={confirmDelete ? `“${confirmDelete.title}” sai da biblioteca${confirmDelete.fileKey ? ' e o arquivo é removido deste aparelho' : ''}. O índice no backup deixa de incluir este item.` : undefined}
        confirmLabel="Excluir"
        tone="danger"
        busy={busy}
        onConfirm={() => {
          if (!confirmDelete) return;
          setBusy(true);
          void deleteLibraryItem(confirmDelete)
            .then(async () => { setConfirmDelete(null); await reload(); setFeedback('Item excluído.'); })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Não foi possível excluir.'))
            .finally(() => setBusy(false));
        }}
        onCancel={() => setConfirmDelete(null)}
      />

      {editorItem && (
        <ImageEditor
          item={editorItem}
          onClose={() => setEditorItem(null)}
          onSaved={async (message) => { setEditorItem(null); await reload(); setFeedback(message); }}
        />
      )}
    </div>
  );
}

function trimmedBytes(bytes: number): string {
  return bytes > 0 ? formatBytes(bytes) : '0 B';
}
