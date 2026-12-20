import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useNoteStore } from '@/stores/noteStore';
import type { Note } from '@/types';
import type { NoteInput } from '@/services/notes';
import { cn, formatDateBR } from '@/utils/date';
import { ConfirmDialog, SkeletonList, PageHeader } from '@/components/ui';
import { listDeletedNotes, restoreDeletedNote } from '@/services/notes';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { NoteRelations } from '@/components/LinkedKnowledge';

const categories: [string, string][] = [
  ['personal', 'Pessoal'], ['study', 'Estudos'], ['school', 'Escola'], ['ideas', 'Ideias'], ['work', 'Trabalho'], ['other', 'Outros'],
];
const catLabel = (c: string) => categories.find(([v]) => v === c)?.[1] ?? 'Pessoal';

export function NotesPage() {
  const notes = useNoteStore((s) => s.notes);
  const loading = useNoteStore((s) => s.loading);
  const load = useNoteStore((s) => s.load);
  const create = useNoteStore((s) => s.create);
  const update = useNoteStore((s) => s.update);
  const remove = useNoteStore((s) => s.remove);
  const togglePinned = useNoteStore((s) => s.togglePinned);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<Array<{ id: string; label: string; deletedAt: string }>>(() => listDeletedNotes());
  const [trashOpen, setTrashOpen] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setDeleted(listDeletedNotes()); }, [notes]);

  // Acesso direto vindo de um backlink (/anotacoes?note=ID): abre a anotação.
  useEffect(() => {
    const noteId = searchParams.get('note');
    if (!noteId || notes.length === 0) return;
    const target = notes.find((n) => n.id === noteId);
    if (target) {
      setEditing(target);
      setFormOpen(true);
      setFormDirty(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, notes, setSearchParams]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (category !== 'all' && n.category !== category) return false;
      if (!q) return true;
      return `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [notes, search, category]);

  const closeForm = () => { setFormOpen(false); setEditing(null); setFormDirty(false); };
  const requestClose = () => { if (formDirty) setConfirmClose(true); else closeForm(); };
  const openForm = (note: Note | null) => { setEditing(note); setFormOpen(true); setFormDirty(false); };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pessoal"
        title="Anotações"
        description="Um lugar simples para tirar ideias da cabeça e guardar o que importa."
        actions={(
          <button className="btn-primary self-start sm:self-auto" onClick={() => openForm(null)}>Nova anotação</button>
        )}
      />

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Captura'}</p>
              <h2 className="mt-1.5 text-lg font-semibold">{editing ? 'Editar anotação' : 'Nova anotação'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={requestClose}>Fechar</button>
          </div>
          <NoteForm
            initial={editing}
            onDirtyChange={setFormDirty}
            onCancel={requestClose}
            onSubmit={async (input) => {
              if (editing) await update(editing.id, input);
              else await create(input);
              closeForm();
            }}
          />
          {editing && <NoteRelations noteId={editing.id} />}
        </div>
      )}

      {notes.length > 0 && (
        <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-sm">
            <input className="input" placeholder="Buscar por título, texto ou tag..." value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar anotações" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={cn('chip', category === 'all' && 'chip-active')} onClick={() => setCategory('all')}>Todas ({notes.length})</button>
            {categories.filter(([v]) => notes.some((n) => n.category === v)).map(([v, l]) => (
              <button key={v} className={cn('chip', category === v && 'chip-active')} onClick={() => setCategory(v)}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {loading && <div role="status" aria-label="Carregando"><SkeletonList rows={2} /></div>}

      {!loading && notes.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-base font-semibold">Nenhuma anotação ainda</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
            Escreva uma ideia, um resumo de aula ou uma lista rápida. Você pode fixar o que precisar lembrar mais.
          </p>
          <button className="btn-primary mt-4" onClick={() => openForm(null)}>Criar primeira anotação</button>
        </div>
      )}

      {!loading && notes.length > 0 && filtered.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-base font-semibold">Nada encontrado</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Tente outra palavra ou selecione “Todas”.</p>
          <button className="btn-secondary mt-4" onClick={() => { setSearch(''); setCategory('all'); }}>Limpar filtros</button>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((n) => (
            <article key={n.id} className={cn('card flex flex-col p-4 md:p-5', n.pinned && 'border-[color-mix(in_srgb,var(--accent)_35%,var(--border))]')}>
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
                  onClick={() => void togglePinned(n.id)}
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
                <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => { openForm(n); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar</button>
                {confirmId === n.id ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                    <span>Excluir? Dá para restaurar.</span>
                    <button className="font-medium text-[var(--danger)] hover:underline" onClick={async () => { await remove(n.id); setConfirmId(null); setDeleted(listDeletedNotes()); }}>Sim</button>
                    <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmId(null)}>Não</button>
                  </span>
                ) : (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmId(n.id)}>Excluir</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmClose}
        title="Descartar alterações?"
        description="Há mudanças não salvas nesta anotação. Se fechar agora, elas serão perdidas."
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        tone="danger"
        onConfirm={() => { setConfirmClose(false); closeForm(); }}
        onCancel={() => setConfirmClose(false)}
      />

      {deleted.length > 0 && (
        <section className="card p-4 md:p-5" aria-label="Anotações excluídas recentemente">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Excluídas recentemente</h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">As últimas anotações apagadas ficam aqui e podem voltar.</p>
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
      )}
    </div>
  );
}

function NoteForm({ initial, onCancel, onSubmit, onDirtyChange }: { initial: Note | null; onCancel: () => void; onSubmit: (i: NoteInput) => Promise<void>; onDirtyChange?: (dirty: boolean) => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'personal');
  const [tags, setTags] = useState(initial?.tags.join(', ') ?? '');
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dirty = title !== (initial?.title ?? '') || content !== (initial?.content ?? '')
    || category !== (initial?.category ?? 'personal') || tags !== (initial?.tags.join(', ') ?? '')
    || pinned !== (initial?.pinned ?? false);
  useUnsavedChanges(dirty && !submitting);
  useEffect(() => { onDirtyChange?.(dirty && !submitting); }, [dirty, submitting, onDirtyChange]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Dê um título para a anotação.'); return; }
    setError(null); setSubmitting(true);
    try {
      const tagList = tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean).slice(0, 12);
      await onSubmit({ title: title.trim(), content, category, tags: Array.from(new Set(tagList)), pinned });
    } finally { setSubmitting(false); }
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div>
        <label className="label" htmlFor="nt-title">Título *</label>
        <input id="nt-title" className="input" placeholder="Ex.: Ideia para o trabalho de história" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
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
        <label className="label" htmlFor="nt-content">Conteúdo</label>
        <textarea id="nt-content" className="input min-h-[160px] resize-y py-3 leading-6" placeholder="Escreva livremente..." value={content} onChange={(e) => setContent(e.target.value)} maxLength={8000} />
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3.5 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
        <span>Fixar no topo da lista</span>
      </label>
      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Salvar anotação'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}
