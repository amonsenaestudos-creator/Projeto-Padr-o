import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Check, FileText, FolderKanban, Lightbulb, ListChecks, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useInboxStore } from '@/stores/inboxStore';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useNoteStore } from '@/stores/noteStore';
import { useProjectStore } from '@/stores/projectStore';
import { INBOX_KIND_LABEL, type InboxTarget } from '@/services/inbox';
import { CAPTURE_KIND_LABEL, classifyCapture, type CaptureKind } from '@/services/capture';
import type { InboxItem, InboxKind } from '@/types';
import { cn } from '@/utils/date';
import { PageHeader } from '@/components/ui';

const KINDS: InboxKind[] = ['idea', 'reminder', 'task', 'event', 'note', 'problem'];

/** Traduz o destino sugerido pela captura para os tipos da caixa. */
const SUGGESTED_KIND: Record<CaptureKind, InboxKind> = {
  task: 'task',
  event: 'event',
  note: 'note',
  finance: 'reminder',
  leisure: 'idea',
  habit: 'reminder',
  inbox: 'idea',
};

function suggestionFor(content: string): { kind: InboxKind; capture: CaptureKind } | null {
  const text = content.trim();
  if (!text) return null;
  const draft = classifyCapture(text);
  return { kind: SUGGESTED_KIND[draft.kind], capture: draft.kind };
}

export function InboxPage() {
  const items = useInboxStore((s) => s.items);
  const loading = useInboxStore((s) => s.loading);
  const add = useInboxStore((s) => s.add);
  const update = useInboxStore((s) => s.update);
  const setStatus = useInboxStore((s) => s.setStatus);
  const remove = useInboxStore((s) => s.remove);
  const convert = useInboxStore((s) => s.convert);

  const [content, setContent] = useState('');
  const [kind, setKind] = useState<InboxKind>('idea');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editKind, setEditKind] = useState<InboxKind>('idea');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const typedSuggestion = useMemo(() => suggestionFor(content), [content]);

  const pending = items.filter((i) => i.status === 'pending');
  const processed = items.filter((i) => i.status === 'processed');
  const archived = items.filter((i) => i.status === 'archived');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setBusy(true); setError(null); setFeedback(null);
    try {
      await add(content, kind);
      setContent('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível guardar.'); }
    finally { setBusy(false); }
  };

  const doConvert = async (item: InboxItem, target: InboxTarget) => {
    setBusy(true); setError(null);
    try {
      await convert(item, target);
      // recarrega os módulos de destino para refletir imediatamente
      if (target === 'task') await useTaskStore.getState().load();
      if (target === 'event') {
        const today = new Date();
        const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        await useEventStore.getState().loadRange(iso, iso);
      }
      if (target === 'note') await useNoteStore.getState().load();
      if (target === 'project') await useProjectStore.getState().load();
      setFeedback(`Convertido em ${target === 'task' ? 'tarefa' : target === 'event' ? 'compromisso de hoje' : target === 'note' ? 'anotação' : 'projeto'}.`);
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível converter.'); }
    finally { setBusy(false); }
  };

  const startEdit = (item: InboxItem) => { setEditingId(item.id); setEditContent(item.content); setEditKind(item.kind); };
  const saveEdit = async () => {
    if (!editingId) return;
    setBusy(true); setError(null);
    try { await update(editingId, editContent, editKind); setEditingId(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setBusy(false); }
  };

  const applySuggestions = async () => {
    setBulkBusy(true);
    setError(null);
    let changed = 0;
    try {
      for (const id of selected) {
        const item = items.find((entry) => entry.id === id);
        if (!item) continue;
        const suggestion = suggestionFor(item.content);
        if (!suggestion || suggestion.kind === item.kind) continue;
        await update(item.id, item.content, suggestion.kind);
        changed += 1;
      }
      setFeedback(changed > 0 ? `${changed} item(ns) classificados. Nada foi convertido — só o tipo mudou.` : 'Nenhum item precisava de ajuste.');
      setSelected([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível classificar os itens.');
    } finally {
      setBulkBusy(false);
    }
  };

  const archiveSelected = async () => {
    setBulkBusy(true);
    setError(null);
    try {
      for (const id of selected) await setStatus(id, 'archived');
      setFeedback(`${selected.length} item(ns) arquivados.`);
      setSelected([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível arquivar.');
    } finally {
      setBulkBusy(false);
    }
  };

  const toggleSelected = (id: string) => {
    setSelected((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Captura"
        title="Caixa de entrada"
        description="Guarde agora, organize depois. Escreva a ideia, lembrete ou problema sem preencher nada além do texto e do tipo — depois transforme em tarefa, compromisso, anotação ou projeto."
      />

      <form onSubmit={(e) => void submit(e)} className="card p-5 md:p-6">
        <label className="label" htmlFor="inbox-content">O que você quer guardar?</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="inbox-content" className="input flex-1" maxLength={1000} autoComplete="off"
            placeholder="Ex.: estudar equações para a prova de matemática"
            value={content} onChange={(e) => setContent(e.target.value)} disabled={busy}
          />
          <button type="submit" className="btn-primary shrink-0" disabled={busy || !content.trim()}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Guardar
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Tipo do item">
          {KINDS.map((k) => (
            <button key={k} type="button" className={cn('chip', kind === k && 'chip-active')} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {INBOX_KIND_LABEL[k]}
            </button>
          ))}
        </div>
        {typedSuggestion && typedSuggestion.kind !== kind && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
            O texto parece <strong className="font-semibold text-[var(--text)]">{CAPTURE_KIND_LABEL[typedSuggestion.capture].toLowerCase()}</strong>.
            <button type="button" className="chip !min-h-7 !px-2 !text-[11px]" onClick={() => setKind(typedSuggestion.kind)}>
              Usar tipo {INBOX_KIND_LABEL[typedSuggestion.kind]}
            </button>
          </p>
        )}
        {error && <p className="callout callout-danger mt-3 text-sm text-[var(--danger)]" role="alert">{error}</p>}
        {feedback && <p className="mt-3 text-sm text-[var(--ok)]" role="status">{feedback}</p>}
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">Para organizar ({pending.length})</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {selected.length > 0 && (
              <>
                <span className="text-[11.5px] text-[var(--text-muted)]">{selected.length} selecionado(s)</span>
                <button
                  type="button"
                  className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]"
                  disabled={bulkBusy}
                  onClick={() => void applySuggestions()}
                >
                  Aplicar sugestões
                </button>
                <button
                  type="button"
                  className="btn-ghost !min-h-8 !px-2.5 !text-[11.5px]"
                  disabled={bulkBusy}
                  onClick={() => void archiveSelected()}
                >
                  Arquivar
                </button>
                <button type="button" className="btn-ghost !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => setSelected([])}>Limpar</button>
              </>
            )}
            {loading && <span className="text-xs text-[var(--text-muted)]">Carregando…</span>}
          </div>
        </div>
        {!loading && pending.length === 0 && (
          <div className="empty-state">
            <Lightbulb className="h-5 w-5" aria-hidden="true" />
            <p className="font-medium text-[var(--text)]">Caixa de entrada vazia</p>
            <p className="text-sm text-[var(--text-muted)]">Tudo que você guardar aqui fica esperando o momento certo de virar tarefa, compromisso ou projeto.</p>
          </div>
        )}
        {pending.map((item) => (
          <article key={item.id} className="card-flat p-4">
            {editingId === item.id ? (
              <div className="space-y-2">
                <input className="input" value={editContent} onChange={(e) => setEditContent(e.target.value)} maxLength={1000} aria-label="Editar conteúdo" />
                <div className="flex flex-wrap items-center gap-2">
                  {KINDS.map((k) => (
                    <button key={k} type="button" className={cn('chip', editKind === k && 'chip-active')} aria-pressed={editKind === k} onClick={() => setEditKind(k)}>{INBOX_KIND_LABEL[k]}</button>
                  ))}
                  <button className="btn-primary !min-h-9 !px-3 text-xs" onClick={() => void saveEdit()} disabled={busy}><Check className="h-4 w-4" aria-hidden="true" /> Salvar</button>
                  <button className="btn-ghost !min-h-9 !px-3 text-xs" onClick={() => setEditingId(null)}>Cancelar</button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
                      checked={selected.includes(item.id)}
                      onChange={() => toggleSelected(item.id)}
                      aria-label={`Selecionar: ${item.content.slice(0, 60)}`}
                    />
                    <div className="min-w-0">
                    <p className="whitespace-pre-wrap break-words text-[15px]">{item.content}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="badge badge-neutral">{INBOX_KIND_LABEL[item.kind]}</span>
                      <span>{new Date(item.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                      {(() => {
                        const suggestion = suggestionFor(item.content);
                        if (!suggestion || suggestion.kind === item.kind) return null;
                        return (
                          <button type="button" className="chip !min-h-6 !px-2 !text-[10.5px]" onClick={() => void update(item.id, item.content, suggestion.kind)} title="Só o tipo muda; converter continua sendo uma escolha sua">
                            Sugestão: {INBOX_KIND_LABEL[suggestion.kind]}
                          </button>
                        );
                      })()}
                    </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button className="icon-btn !h-9 !w-9" onClick={() => startEdit(item)} aria-label="Editar item" title="Editar"><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                    <button className="icon-btn !h-9 !w-9" onClick={() => void setStatus(item.id, 'archived')} aria-label="Arquivar item" title="Arquivar"><Archive className="h-4 w-4" aria-hidden="true" /></button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[var(--text-muted)]">Transformar em:</span>
                  <button className="chip" onClick={() => void doConvert(item, 'task')} disabled={busy}><ListChecks className="h-3.5 w-3.5" aria-hidden="true" /> Tarefa</button>
                  <button className="chip" onClick={() => void doConvert(item, 'event')} disabled={busy}><ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" /> Compromisso hoje</button>
                  <button className="chip" onClick={() => void doConvert(item, 'note')} disabled={busy}><FileText className="h-3.5 w-3.5" aria-hidden="true" /> Anotação</button>
                  <button className="chip" onClick={() => void doConvert(item, 'project')} disabled={busy}><FolderKanban className="h-3.5 w-3.5" aria-hidden="true" /> Projeto</button>
                </div>
              </>
            )}
          </article>
        ))}
      </section>

      {processed.length > 0 && (
        <section className="space-y-2">
          <h2 className="section-title">Processados ({processed.length})</h2>
          {processed.map((item) => (
            <div key={item.id} className="card-flat flex items-start justify-between gap-3 p-3 opacity-90">
              <div className="min-w-0">
                <p className="break-words text-sm">{item.content}</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">{item.processedTo ?? 'Processado'}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button className="icon-btn !h-8 !w-8" onClick={() => void setStatus(item.id, 'pending')} aria-label="Voltar para pendentes" title="Reabrir"><ArchiveRestore className="h-4 w-4" aria-hidden="true" /></button>
                {confirmId === item.id ? (
                  <button className="btn-danger !min-h-8 !px-2.5 text-xs" onClick={() => { void remove(item.id); setConfirmId(null); }}>Excluir?</button>
                ) : (
                  <button className="icon-btn !h-8 !w-8" onClick={() => setConfirmId(item.id)} aria-label="Excluir item" title="Excluir"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {archived.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-medium">Arquivados ({archived.length})</summary>
          <div className="mt-3 space-y-2">
            {archived.map((item) => (
              <div key={item.id} className="card-flat flex items-start justify-between gap-3 p-3">
                <p className="min-w-0 break-words text-sm text-[var(--text-muted)]">{item.content}</p>
                <div className="flex shrink-0 gap-1">
                  <button className="icon-btn !h-8 !w-8" onClick={() => void setStatus(item.id, 'pending')} aria-label="Restaurar item" title="Restaurar"><ArchiveRestore className="h-4 w-4" aria-hidden="true" /></button>
                  <button className="icon-btn !h-8 !w-8" onClick={() => void remove(item.id)} aria-label="Excluir item" title="Excluir"><X className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
