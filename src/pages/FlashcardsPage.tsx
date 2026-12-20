import { useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PageHeader, EmptyState, ConfirmDialog, StatusMessage, SkeletonList } from '@/components/ui';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import {
  RATING_LABEL, createFlashcard, deleteFlashcard, getFlashcardStats, listDueFlashcards, listFlashcards,
  resetFlashcardProgress, reviewFlashcard, scheduleReview, updateFlashcard,
  type Flashcard, type FlashcardStats, type ReviewRating,
} from '@/services/flashcards';

const RATINGS: ReviewRating[] = ['again', 'hard', 'good', 'easy'];

export function FlashcardsPage() {
  const subjects = useAcademicsStore((s) => s.subjects);
  const loadSubjects = useAcademicsStore((s) => s.load);
  const save = useSaveStatus();

  const [cards, setCards] = useState<Flashcard[]>([]);
  const [due, setDue] = useState<Flashcard[]>([]);
  const [stats, setStats] = useState<FlashcardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [source, setSource] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Flashcard | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [reviewIndex, setReviewIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [reviewingFinished, setReviewingFinished] = useState(false);
  const [busyCard, setBusyCard] = useState<string | null>(null);

  const dirty = formOpen && (front.trim().length > 0 || back.trim().length > 0 || source.trim().length > 0 || subjectId !== '');
  useUnsavedChanges(dirty && !saving);

  const refresh = async () => {
    try {
      const [all, dueCards, metrics] = await Promise.all([listFlashcards(), listDueFlashcards(todayISO(), 50), getFlashcardStats()]);
      setCards(all);
      setDue(dueCards);
      setStats(metrics);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os flashcards.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    if (useAcademicsStore.getState().subjects.length === 0) void loadSubjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = due[reviewIndex] ?? null;
  const subjectName = (id: string | null) => subjects.find((s) => s.id === id)?.name ?? null;

  const previews = useMemo(() => {
    if (!current) return null;
    return Object.fromEntries(RATINGS.map((rating) => [rating, scheduleReview(current, rating).intervalLabel])) as Record<ReviewRating, string>;
  }, [current]);

  const openCreate = () => {
    setEditing(null); setFront(''); setBack(''); setSubjectId(''); setSource(''); setFormError(null); setFormOpen(true);
  };
  const openEdit = (card: Flashcard) => {
    setEditing(card); setFront(card.front); setBack(card.back); setSubjectId(card.subjectId ?? ''); setSource(card.source);
    setFormError(null); setFormOpen(true);
  };
  const closeForm = () => { setFormOpen(false); setEditing(null); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true); setFormError(null);
    try {
      const input = { front, back, source, subjectId: subjectId || null };
      if (editing) await updateFlashcard(editing.id, input);
      else await createFlashcard(input);
      await refresh();
      save.show('Cartão salvo.', 'ok');
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o cartão.');
    } finally { setSaving(false); }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteFlashcard(deleteTarget.id);
      await refresh();
      save.show('Cartão excluído.', 'ok');
      setDeleteTarget(null);
    } finally { setDeleting(false); }
  };

  const answer = async (rating: ReviewRating) => {
    if (!current) return;
    setReviewing(true);
    try {
      const wasLast = reviewIndex >= due.length - 1;
      await reviewFlashcard(current, rating);
      setReviewedCount((count) => count + 1);
      setRevealed(false);
      if (wasLast) {
        setReviewingFinished(true);
        setReviewIndex(0);
      } else setReviewIndex(reviewIndex);
      await refresh();
    } finally { setReviewing(false); }
  };

  const resetProgress = async (card: Flashcard) => {
    setBusyCard(card.id);
    try {
      await resetFlashcardProgress(card.id);
      await refresh();
    } finally { setBusyCard(null); }
  };

  const startReview = async () => {
    setLoading(true);
    setReviewedCount(0); setReviewingFinished(false); setReviewIndex(0); setRevealed(false);
    await refresh();
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Estudos"
        title="Flashcards"
        description="Cartões com repetição espaçada: você revisa na hora certa, sem depender de sorte. Cada resposta muda o próximo intervalo."
        actions={<button type="button" className="btn-primary" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> Novo cartão</button>}
      />

      <section className="card p-4 md:p-5" aria-label="Seus números de revisão">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Cartões', value: stats ? String(stats.total) : '—' },
            { label: 'Para hoje', value: stats ? String(stats.dueToday) : '—' },
            { label: 'Aprendidos', value: stats ? String(stats.learned) : '—' },
            { label: 'Retenção (30 dias)', value: stats?.retentionPct === null || !stats ? '—' : `${stats.retentionPct}%` },
          ].map((metric) => (
            <div key={metric.label} className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
              <p className="text-[11px] uppercase tracking-[0.08em] text-[var(--text-soft)]">{metric.label}</p>
              <p className="mt-1 text-xl font-semibold tabular">{metric.value}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] leading-5 text-[var(--text-muted)]">
          Retenção considera as revisões dos últimos 30 dias neste aparelho. Sem revisões registradas, não mostramos número inventado.
        </p>
      </section>

      {formOpen && (
        <section className="card p-4 md:p-6" aria-label={editing ? 'Editar cartão' : 'Novo cartão'}>
          <h2 className="text-base font-semibold">{editing ? 'Editar cartão' : 'Novo cartão'}</h2>
          <form className="mt-4 space-y-4" onSubmit={submit}>
            <div>
              <label className="label" htmlFor="fc-front">Frente (pergunta) *</label>
              <textarea id="fc-front" className="input min-h-[90px] resize-y py-3" maxLength={500} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Ex.: O que foi a Revolta da Vacina?" />
            </div>
            <div>
              <label className="label" htmlFor="fc-back">Verso (resposta) *</label>
              <textarea id="fc-back" className="input min-h-[90px] resize-y py-3" maxLength={3000} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Ex.: Revolta popular no Rio de Janeiro (1904) contra a vacinação obrigatória." />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="fc-subject">Disciplina</label>
                <select id="fc-subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                  <option value="">Sem disciplina</option>
                  {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="fc-source">Fonte (opcional)</label>
                <input id="fc-source" className="input" maxLength={120} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Ex.: capítulo 4, página 82" />
              </div>
            </div>
            {formError && <p className="text-xs text-[var(--danger)]" role="alert">{formError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar cartão'}</button>
              <button type="button" className="btn-secondary" onClick={closeForm} disabled={saving}>Cancelar</button>
            </div>
          </form>
        </section>
      )}

      <StatusMessage message={save.message} tone={save.tone} />

      <section className="card p-4 md:p-6" aria-label="Revisão de hoje">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Revisão de hoje</h2>
            <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Cartões vencidos até {formatDateBR(todayISO())}. Nada é marcado como aprendido sem você responder.</p>
          </div>
          {due.length > 0 && <span className="badge badge-neutral">{due.length} na fila</span>}
        </div>

        {loading && <div className="mt-4" role="status" aria-label="Carregando flashcards"><SkeletonList rows={2} /></div>}
        {error && <p className="mt-3 text-sm text-[var(--danger)]" role="alert">{error}</p>}

        {!loading && due.length === 0 && (
          <EmptyState
            className="mt-4"
            icon={BookOpenCheck}
            title={cards.length === 0 ? 'Nenhum cartão ainda' : 'Nada vencido agora'}
            description={cards.length === 0
              ? 'Crie o primeiro cartão com uma pergunta e uma resposta. O app calcula quando você deve revê-lo.'
              : 'Volte quando algum cartão vencer. O intervalo aparece na lista abaixo.'}
            action={cards.length === 0 ? <button type="button" className="btn-secondary" onClick={openCreate}>Criar cartão</button> : undefined}
          />
        )}

        {!loading && due.length > 0 && !reviewingFinished && current && (
          <div className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
              <span>Cartão {reviewIndex + 1} de {due.length}</span>
              <span>{subjectName(current.subjectId) ?? 'Sem disciplina'}{current.source ? ` · ${current.source}` : ''}</span>
            </div>
            <p className="mt-3 whitespace-pre-wrap break-words text-[15px] font-medium leading-6">{current.front}</p>
            {!revealed ? (
              <button type="button" className="btn-primary mt-4 w-full sm:w-auto" onClick={() => setRevealed(true)}>Mostrar resposta</button>
            ) : (
              <>
                <div className="mt-3 rounded-[10px] border border-[var(--border)] bg-[var(--bg-elev)] p-3.5">
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{current.back}</p>
                </div>
                <p className="mt-3 text-[11.5px] text-[var(--text-muted)]">Como foi? A resposta define o próximo intervalo.</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {RATINGS.map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      className={cn('btn-secondary flex-col !items-start !gap-0.5 !px-3 !py-2 text-left', rating === 'again' && 'border-[color-mix(in_srgb,var(--danger)_30%,var(--border))]')}
                      onClick={() => void answer(rating)}
                      disabled={reviewing}
                    >
                      <span className="text-[13px] font-semibold">{RATING_LABEL[rating]}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{previews?.[rating] ?? ''}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {reviewingFinished && (
          <div className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--accent-soft)] p-4">
            <p className="text-sm font-semibold">Sessão concluída: {reviewedCount} {reviewedCount === 1 ? 'cartão revisado' : 'cartões revisados'}</p>
            <p className="mt-1 text-[12px] text-[var(--text-muted)]">Os próximos vencimentos já foram recalculados. Você pode revisar de novo quando quiser.</p>
            <button type="button" className="btn-secondary mt-3" onClick={() => void startReview()}>Atualizar fila</button>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-label="Todos os cartões">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Todos os cartões</h2>
          {due.length > 0 && !reviewingFinished && <button type="button" className="btn-ghost text-xs" onClick={() => void startReview()}>Recomeçar fila</button>}
        </div>
        {!loading && cards.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nada aqui ainda.</p>}
        <ul className="space-y-2">
          {cards.map((card) => {
            const isDue = card.dueDate <= todayISO();
            return (
              <li key={card.id} className="card-flat flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{card.front}</p>
                  <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
                    {subjectName(card.subjectId) ?? 'Sem disciplina'} · {card.repetitions === 0 ? 'nunca revisado' : `${card.repetitions} acerto(s) seguidos`} · {card.lapses > 0 ? `${card.lapses} esquecimento(s) · ` : ''}
                    {isDue ? 'vence hoje' : `vence em ${formatDateBR(card.dueDate)}`} · facilidade {card.ease.toFixed(2)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => openEdit(card)}><Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Editar</button>
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" disabled={busyCard === card.id} onClick={() => void resetProgress(card)}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reiniciar</button>
                  <button type="button" className="btn-ghost px-2 py-1 text-xs text-[var(--danger)]" onClick={() => setDeleteTarget(card)}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir</button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <details className="card p-4 md:p-5">
        <summary className="cursor-pointer text-sm font-semibold">Como o intervalo é calculado (SM-2 simplificado)</summary>
        <div className="mt-3 space-y-2 text-[12.5px] leading-6 text-[var(--text-muted)]">
          <p>Cada cartão guarda uma facilidade que começa em 2.5, o intervalo atual e quantas revisões seguidas você acertou.</p>
          <p>“De novo” volta as repetições a zero, deixa o cartão para hoje e reduz a facilidade em 0.2 (mínimo 1.3), registrando um esquecimento.</p>
          <p>Acertos ajustam a facilidade pela fórmula do SM-2. O intervalo é 1 dia no primeiro acerto, 6 dias no segundo e, depois, intervalo anterior × facilidade. “Fácil” recebe bônus de 1.3.</p>
          <p>Cada resposta fica registrada no histórico de revisões e entra no backup completo. Reiniciar apaga só o agendamento, não o conteúdo nem o histórico.</p>
        </div>
      </details>

      <ConfirmDialog
        open={!!deleteTarget}
        tone="danger"
        title="Excluir este cartão?"
        description={deleteTarget ? `“${deleteTarget.front}” e o histórico de revisões dele serão apagados. Não dá para desfazer.` : undefined}
        confirmLabel="Excluir cartão"
        busy={deleting}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
