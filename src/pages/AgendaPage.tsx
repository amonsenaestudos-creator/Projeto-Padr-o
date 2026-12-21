import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEventStore, addDays } from '@/stores/eventStore';
import type { EventItem } from '@/types';
import { CalendarDays, Check, ChevronLeft, ChevronRight, FileDown, RotateCcw, SquareCheck, Trash2 } from 'lucide-react';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { ConfirmDialog, EmptyState, Field, PageHeader, Segmented, SkeletonList } from '@/components/ui';
import { BatchBar } from '@/components/BatchBar';
import { batchFileName, describeBatchOutcome, isBatchComplete, pruneSelection, runBatch } from '@/services/batch';
import { buildIcs } from '@/services/calendarIcs';
import { downloadTextFile } from '@/services/dataTransfer';
import { LinkedKnowledge } from '@/components/LinkedKnowledge';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { StatusMessage } from '@/components/ui';
import { listRecentDeletionsOf, removeRecentDeletion, type RecentDeletion } from '@/services/recentDeletions';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseCustomization } from '@/services/customization';

const typeMeta: Record<EventItem['type'], { label: string; dot: string; badge: string }> = {
  class: { label: 'Aula', dot: 'bg-[var(--ev-class)]', badge: 'badge-info' },
  exam: { label: 'Prova', dot: 'bg-[var(--ev-exam)]', badge: 'badge-danger' },
  assignment: { label: 'Trabalho', dot: 'bg-[var(--ev-assignment)]', badge: 'badge-warn' },
  appointment: { label: 'Compromisso', dot: 'bg-[var(--ev-appointment)]', badge: 'badge-ok' },
  workout: { label: 'Treino', dot: 'bg-[var(--ev-workout)]', badge: 'badge-neutral' },
  personal: { label: 'Pessoal', dot: 'bg-[var(--ev-personal)]', badge: 'badge-neutral' },
  other: { label: 'Outro', dot: 'bg-[var(--ev-personal)]', badge: 'badge-neutral' },
};

const schema = z.object({
  title: z.string().min(1, 'Informe um título.').max(140),
  type: z.enum(['class', 'exam', 'assignment', 'appointment', 'workout', 'personal', 'other']),
  startDate: z.string().min(10, 'Informe a data.'),
  startTime: z.string().optional().default(''),
  endTime: z.string().optional().default(''),
  location: z.string().max(120).optional().default(''),
  description: z.string().max(1000).optional().default(''),
});
type FormValues = z.infer<typeof schema>;

export function AgendaPage() {
  const events = useEventStore((s) => s.events);
  const loading = useEventStore((s) => s.loading);
  const loadRange = useEventStore((s) => s.loadRange);
  const create = useEventStore((s) => s.create);
  const update = useEventStore((s) => s.update);
  const remove = useEventStore((s) => s.remove);
  const restoreDeleted = useEventStore((s) => s.restoreDeleted);

  const [selected, setSelected] = useState(todayISO());
  const [view, setView] = useState<'day' | 'week' | 'month'>(() => parseCustomization(useSettingsStore.getState().values.customization, useSettingsStore.getState().values).modules.agenda.defaultView);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [recent, setRecent] = useState<RecentDeletion<'event'>[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const save = useSaveStatus();

  /* ------------------------- operações em lote ------------------------- */
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNote, setBatchNote] = useState<{ tone: 'ok' | 'danger' | 'info'; text: string; undo?: () => Promise<void> } | null>(null);
  const [batchConfirmDelete, setBatchConfirmDelete] = useState(false);

  const eventInputOf = (event: EventItem) => ({
    title: event.title, description: event.description, type: event.type, startDate: event.startDate, startTime: event.startTime,
    endDate: event.endDate, endTime: event.endTime, location: event.location, relatedSubjectId: event.relatedSubjectId,
  });

  useEffect(() => { setRecent(listRecentDeletionsOf('event')); }, [events]);
  useUnsavedChanges(formDirty && formOpen);

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    setFormDirty(false);
  };

  const requestClose = () => {
    if (formDirty) setDiscardOpen(true);
    else closeForm();
  };

  const restoreRecent = async (deletionId: string, label: string) => {
    setRestoringId(deletionId);
    try {
      await restoreDeleted(deletionId);
      setRecent(listRecentDeletionsOf('event'));
      save.show(`“${label}” restaurado.`, 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível restaurar o evento.');
    } finally {
      setRestoringId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const label = deleteTarget.title;
      await remove(deleteTarget.id);
      setDeleteTarget(null);
      save.show(`“${label}” excluído. Dá para restaurar em Exclusões recentes.`, 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível excluir o evento.');
    } finally {
      setDeleting(false);
    }
  };

  const weekStart = useMemo(() => {
    const d = new Date(selected + 'T00:00:00');
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [selected]);

  const monthStart = useMemo(() => `${selected.slice(0, 7)}-01`, [selected]);
  const monthEnd = useMemo(() => {
    const [year, month] = selected.split('-').map(Number);
    const last = new Date(year ?? 2026, month ?? 1, 0).getDate();
    return `${selected.slice(0, 7)}-${String(last).padStart(2, '0')}`;
  }, [selected]);
  const rangeFrom = view === 'month' ? monthStart : view === 'week' ? weekStart : selected;
  const rangeTo = view === 'month' ? monthEnd : view === 'week' ? addDays(weekStart, 6) : selected;

  useEffect(() => {
    void loadRange(rangeFrom, rangeTo);
  }, [rangeFrom, rangeTo, loadRange]);

  const dayEvents = useMemo(
    () => events.filter((e) => e.startDate === selected).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99')),
    [events, selected],
  );

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  /** Calendário mensal: apenas quadrículas dos dias reais do mês. */
  const monthCells = useMemo(() => {
    const [year, month] = selected.split('-').map(Number);
    const first = new Date(year ?? 2026, (month ?? 1) - 1, 1);
    const lead = (first.getDay() + 6) % 7;
    const total = new Date(year ?? 2026, month ?? 1, 0).getDate();
    const cells: Array<{ date: string; day: number } | null> = Array.from({ length: lead }, () => null);
    for (let day = 1; day <= total; day += 1) {
      cells.push({ date: `${selected.slice(0, 7)}-${String(day).padStart(2, '0')}`, day });
    }
    return cells;
  }, [selected]);
  const monthLabel = useMemo(
    () => new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(`${monthStart}T12:00:00`)),
    [monthStart],
  );
  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    for (const event of events) {
      const list = map.get(event.startDate) ?? [];
      list.push(event);
      map.set(event.startDate, list);
    }
    for (const list of map.values()) list.sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
    return map;
  }, [events]);

  const pickedEvents = useMemo(() => dayEvents.filter((event) => picked.has(event.id)), [dayEvents, picked]);

  useEffect(() => {
    setPicked((prev) => {
      const next = pruneSelection(prev, events.map((event) => event.id));
      return next.size === prev.size ? prev : next;
    });
  }, [events]);

  const startSelecting = () => { setSelecting(true); setPicked(new Set()); setBatchNote(null); if (view !== 'day') setView('day'); };
  const exitSelecting = () => { setSelecting(false); setPicked(new Set()); setBatchNote(null); };
  const toggleSelect = (id: string) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const runEventBatch = async (verb: string, participle: string, action: (event: EventItem) => Promise<void>) => {
    const targets = pickedEvents;
    if (targets.length === 0) return null;
    setBatchBusy(true); setBatchNote(null);
    const byId = new Map(targets.map((event) => [event.id, event] as const));
    const outcome = await runBatch(targets.map((event) => event.id), async (id) => {
      const event = byId.get(id);
      if (!event) throw new Error('Evento não encontrado.');
      await action(event);
    });
    setBatchNote({ tone: outcome.failed.length ? 'danger' : 'ok', text: describeBatchOutcome(outcome, verb, participle, 'evento', 'eventos') });
    if (isBatchComplete(outcome)) setPicked(new Set());
    setBatchBusy(false);
    return outcome;
  };

  const batchShiftDays = async (days: number) => {
    const verb = days > 0 ? 'adiar' : 'adiantar';
    await runEventBatch(verb, days > 0 ? 'adiado(s)' : 'adiantado(s)', async (event) => {
      await update(event.id, { ...eventInputOf(event), startDate: addDays(event.startDate, days), endDate: event.endDate ? addDays(event.endDate, days) : null });
    });
  };

  const batchType = async (type: EventItem['type']) => {
    await runEventBatch('reclassificar', 'reclassificado(s)', async (event) => {
      if (event.type === type) return;
      await update(event.id, { ...eventInputOf(event), type });
    });
  };

  const batchExport = () => {
    const targets = pickedEvents;
    if (targets.length === 0) return;
    const filename = batchFileName('eventos-selecionados', 'ics');
    downloadTextFile(filename, buildIcs(targets), 'text/calendar;charset=utf-8');
    setBatchNote({ tone: 'ok', text: `Arquivo “${filename}” baixado com ${targets.length} evento(s) no padrão iCalendar, prontos para importar em outra agenda.` });
  };

  const runBatchDelete = async () => {
    setBatchConfirmDelete(false);
    const before = new Set(listRecentDeletionsOf('event').map((entry) => entry.id));
    const outcome = await runEventBatch('excluir', 'excluído(s)', async (event) => { await remove(event.id); });
    const fresh = listRecentDeletionsOf('event').filter((entry) => !before.has(entry.id));
    if (outcome && fresh.length > 0) {
      setBatchNote((prev) => (prev ? {
        ...prev,
        undo: async () => {
          const undoOutcome = await runBatch(fresh.map((entry) => entry.id), async (deletionId) => { await restoreDeleted(deletionId); });
          setBatchNote({
            tone: undoOutcome.failed.length ? 'danger' : 'ok',
            text: undoOutcome.failed.length
              ? `Restauração parcial: ${undoOutcome.succeeded.length} de ${undoOutcome.total} restaurado(s); ${undoOutcome.failed.length} falharam.`
              : `${undoOutcome.succeeded.length} ${undoOutcome.succeeded.length === 1 ? 'evento restaurado' : 'eventos restaurados'} da lixeira.`,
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Planejamento"
        title="Agenda"
        description="Compromissos, aulas e prazos em uma linha do tempo clara."
        actions={(
          <>
            {selecting ? (
              <button type="button" className="btn-secondary" onClick={exitSelecting} aria-pressed="true">Sair da seleção</button>
            ) : (
              <button type="button" className="btn-secondary" onClick={startSelecting} disabled={events.length === 0}>
                <SquareCheck className="h-4 w-4" aria-hidden="true" /> Selecionar
              </button>
            )}
            <button type="button" className="btn-primary" onClick={() => { setFormDirty(false); setEditing(null); setFormOpen(true); }} aria-expanded={formOpen || !!editing}>
              Novo evento
            </button>
          </>
        )}
      />

      <div className="card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-1.5">
            <button type="button" className="icon-btn" onClick={() => {
              if (view === 'month') {
                const [year, month] = selected.split('-').map(Number);
                setSelected(`${month === 1 ? (year ?? 2026) - 1 : year}-${String(month === 1 ? 12 : (month ?? 1) - 1).padStart(2, '0')}-01`);
              } else setSelected(addDays(selected, view === 'week' ? -7 : -1));
            }} aria-label={view === 'month' ? 'Mês anterior' : view === 'week' ? 'Semana anterior' : 'Dia anterior'}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-sm font-semibold">
                {view === 'month' ? monthLabel : view === 'day' ? formatDateBR(selected) : `${formatDateBR(weekStart)}, ${formatDateBR(addDays(weekStart, 6))}`}
              </p>
              <button
                type="button"
                className="text-xs font-medium text-[var(--accent)] hover:underline"
                onClick={() => setSelected(todayISO())}
                disabled={selected === todayISO()}
              >
                {selected === todayISO() ? 'Hoje' : 'Ir para hoje'}
              </button>
            </div>
            <button type="button" className="icon-btn" onClick={() => {
              if (view === 'month') {
                const [year, month] = selected.split('-').map(Number);
                setSelected(`${month === 12 ? (year ?? 2026) + 1 : year}-${String(month === 12 ? 1 : (month ?? 1) + 1).padStart(2, '0')}-01`);
              } else setSelected(addDays(selected, view === 'week' ? 7 : 1));
            }} aria-label={view === 'month' ? 'Próximo mês' : view === 'week' ? 'Próxima semana' : 'Próximo dia'}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <Segmented
            label="Visualização da agenda"
            value={view}
            onChange={setView}
            options={[{ value: 'day', label: 'Dia' }, { value: 'week', label: 'Semana' }, { value: 'month', label: 'Mês' }]}
          />
        </div>
      </div>

      {recent.length > 0 && (
        <section className="card border-[color-mix(in_srgb,var(--accent)_22%,var(--border))] p-3.5" aria-label="Exclusões recentes de eventos">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-muted)] text-[var(--accent)]">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Exclusões recentes</p>
              <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">Restam por pouco tempo: restaure um evento apagado por engano.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {recent.slice(0, 3).map((entry) => (
                  <span key={entry.id} className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] py-1 pl-3 pr-1">
                    <span className="max-w-[180px] truncate text-xs font-medium">{entry.label}</span>
                    <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void restoreRecent(entry.id, entry.label)} disabled={restoringId !== null}>
                      {restoringId === entry.id ? 'Restaurando…' : 'Restaurar'}
                    </button>
                    <button type="button" className="icon-btn !h-8 !w-8" onClick={() => { removeRecentDeletion(entry.id); setRecent(listRecentDeletionsOf('event')); }} aria-label={`Dispensar exclusão de ${entry.label}`} disabled={restoringId !== null}>
                      <span aria-hidden="true">×</span>
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{editing ? 'Editar evento' : 'Novo evento'}</h2>
            <button className="btn-ghost text-xs" onClick={requestClose}>Fechar</button>
          </div>
          <EventForm
            key={editing?.id ?? 'novo'}
            initial={editing}
            defaultDate={selected}
            onDirtyChange={setFormDirty}
            onCancel={requestClose}
            onSubmit={async (values) => {
              const payload = {
                title: values.title,
                type: values.type,
                startDate: values.startDate,
                startTime: values.startTime || null,
                endTime: values.endTime || null,
                location: values.location,
                description: values.description,
              };
              try {
                const wasEditing = editing;
                if (wasEditing) await update(wasEditing.id, payload);
                else await create(payload);
                closeForm();
                save.show(wasEditing ? 'Evento atualizado.' : 'Evento criado.', 'ok');
              } catch (err) {
                save.error(err, 'Não foi possível salvar o evento. Tente de novo.');
              }
            }}
          />
          {editing && (
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <LinkedKnowledge targetType="event" targetId={editing.id} />
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={discardOpen}
        tone="danger"
        title="Descartar alterações não salvas?"
        description="As alterações feitas neste evento ainda não foram salvas. Se fechar agora, elas serão perdidas."
        confirmLabel="Descartar e fechar"
        cancelLabel="Continuar editando"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => { setDiscardOpen(false); closeForm(); }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        tone="danger"
        title="Excluir este evento?"
        description={deleteTarget ? `“${deleteTarget.title}” sairá da agenda. Ele fica disponível em Exclusões recentes para restaurar.` : undefined}
        confirmLabel="Excluir evento"
        busy={deleting}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={() => void confirmDelete()}
      />

      {view === 'day' ? (
        <div className="card p-5 md:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold md:text-lg">Programação de {formatDateBR(selected)}</h2>
            <span className="badge badge-neutral">{dayEvents.length} {dayEvents.length === 1 ? 'evento' : 'eventos'}</span>
          </div>

          <StatusMessage className="mt-3" message={save.message} tone={save.tone} />

          {loading && <div className="mt-4" role="status" aria-label="Carregando agenda"><SkeletonList rows={2} /></div>}

          {!loading && dayEvents.length === 0 && (
            <EmptyState
              className="mt-4"
              icon={CalendarDays}
              title="Dia livre"
              description="Nenhum evento neste dia. Você pode adicionar uma aula, prova, compromisso ou treino."
              action={<button type="button" className="btn-secondary" onClick={() => { setEditing(null); setFormOpen(true); }}>Adicionar evento</button>}
            />
          )}

          <div className="mt-5 space-y-3">
            {dayEvents.map((ev) => (
              <div key={ev.id} className="flex gap-3">
                {selecting && (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={picked.has(ev.id)}
                    aria-label={`Selecionar evento ${ev.title}`}
                    className="batch-check !mt-2"
                    onClick={() => toggleSelect(ev.id)}
                  >
                    {picked.has(ev.id) && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
                  </button>
                )}
                <div className="w-14 shrink-0 pt-1 text-right text-xs font-medium text-[var(--text-muted)]">
                  {ev.startTime ? ev.startTime.slice(0, 5) : '—'}
                </div>
                <div className="flex flex-col items-center pt-1.5">
                  <span className={cn('h-2.5 w-2.5 rounded-full', typeMeta[ev.type].dot)} />
                  <span className="mt-1 w-px flex-1 bg-[var(--border)]" />
                </div>
                <div className="mb-2 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{ev.title}</p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {typeMeta[ev.type].label}
                        {ev.endTime ? ` • até ${ev.endTime.slice(0, 5)}` : ''}
                        {ev.location ? ` • ${ev.location}` : ''}
                      </p>
                      {ev.description && <p className="mt-2 text-sm text-[var(--text-muted)]">{ev.description}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { setFormDirty(false); setEditing(ev); setFormOpen(true); }}>Editar</button>
                      <button className="btn-ghost px-2 py-1 text-xs text-[var(--danger)] hover:text-[var(--danger)]"
                        onClick={() => setDeleteTarget(ev)}>Excluir</button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : view === 'month' ? (
        <section className="card p-3 md:p-5" aria-label={`Calendário de ${monthLabel}`}>
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((label) => (
              <span key={label} className="pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-soft)]">{label}</span>
            ))}
            {monthCells.map((cell, index) => {
              if (!cell) return <span key={`empty-${index}`} aria-hidden="true" />;
              const list = eventsByDay.get(cell.date) ?? [];
              const isToday = cell.date === todayISO();
              const isSelected = cell.date === selected;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => { setSelected(cell.date); }}
                  onDoubleClick={() => { setSelected(cell.date); setView('day'); }}
                  aria-label={`${formatDateBR(cell.date)}: ${list.length} ${list.length === 1 ? 'evento' : 'eventos'}`}
                  className={cn(
                    'flex min-h-[72px] flex-col items-stretch gap-1 rounded-[10px] border p-1.5 text-left align-top transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]',
                    isSelected ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]',
                    !isSelected && isToday && 'border-[color-mix(in_srgb,var(--accent)_40%,var(--border))]',
                  )}
                >
                  <span className={cn('text-[12px] font-semibold tabular', isToday ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]')}>{cell.day}</span>
                  {list.slice(0, 2).map((event) => (
                    <span key={event.id} className="flex min-w-0 items-center gap-1">
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', typeMeta[event.type].dot)} aria-hidden="true" />
                      <span className="truncate text-[10.5px] leading-3">{event.startTime ? `${event.startTime.slice(0, 5)} ` : ''}{event.title}</span>
                    </span>
                  ))}
                  {list.length > 2 && <span className="text-[10px] font-medium text-[var(--accent)]">+{list.length - 2}</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
            <p className="text-[11.5px] text-[var(--text-muted)]">
              Toque em um dia para selecionar e toque duas vezes para abrir a programação do dia.
            </p>
            <button type="button" className="btn-secondary !min-h-9 !px-3 text-xs" onClick={() => setView('day')}>
              Abrir {formatDateBR(selected)}
            </button>
          </div>
        </section>
      ) : (
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:px-0 md:grid-cols-4 xl:grid-cols-7">
          {weekDays.map((d) => {
            const list = events.filter((e) => e.startDate === d).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
            const isToday = d === todayISO();
            const dayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(new Date(d + 'T00:00:00')).replace('.', '');
            return (
              <div key={d} className={cn('card-flat flex w-[172px] shrink-0 snap-start flex-col p-3 sm:w-auto', isToday && 'border-[color-mix(in_srgb,var(--accent)_35%,transparent)]')}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  onClick={() => { setSelected(d); setView('day'); }}
                  aria-label={`Ver ${list.length} ${list.length === 1 ? 'evento' : 'eventos'} de ${formatDateBR(d)}`}
                >
                  <span>
                    <span className={cn('block text-xs font-semibold uppercase tracking-wide', isToday ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]')}>
                      {dayName}
                    </span>
                    <span className={cn('mt-0.5 block text-lg font-semibold leading-tight', isToday && 'text-[var(--accent)]')}>{d.slice(8, 10)}</span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--accent)]">Ver dia</span>
                </button>
                <div className="mt-2 flex-1 space-y-1.5">
                  {list.length === 0 && <p className="rounded-lg border border-dashed border-[var(--border)] px-2 py-1.5 text-[11.5px] text-[var(--text-soft)]">Dia livre</p>}
                  {list.slice(0, 4).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      className="flex w-full items-start gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2 py-1.5 text-left transition-colors hover:border-[var(--border-strong)]"
                      onClick={() => { setSelected(d); setView('day'); }}
                      title={ev.title}
                    >
                      <span className={cn('mt-1 h-1.5 w-1.5 shrink-0 rounded-full', typeMeta[ev.type].dot)} aria-hidden="true" />
                      <span className="min-w-0 text-[12px] leading-4">
                        {ev.startTime && <span className="font-semibold tabular">{ev.startTime.slice(0, 5)} </span>}
                        <span className="font-medium">{ev.title}</span>
                      </span>
                    </button>
                  ))}
                  {list.length > 4 && (
                    <button type="button" className="min-h-8 w-full rounded-lg px-2 text-left text-[11.5px] font-medium text-[var(--accent)]" onClick={() => { setSelected(d); setView('day'); }}>
                      +{list.length - 4} mais
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selecting && (
        <BatchBar
          count={picked.size}
          total={dayEvents.length}
          noun={['evento', 'eventos']}
          onSelectAll={() => setPicked(new Set(dayEvents.map((event) => event.id)))}
          onClear={() => setPicked(new Set())}
          onExit={exitSelecting}
          busy={batchBusy}
          note={batchNote}
          onUndo={() => void handleBatchUndo()}
          onDismissNote={() => setBatchNote(null)}
        >
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchShiftDays(-1)} disabled={batchBusy || picked.size === 0}>
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> −1 dia
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchShiftDays(1)} disabled={batchBusy || picked.size === 0}>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" /> +1 dia
          </button>
          <select
            aria-label="Alterar tipo dos eventos selecionados"
            className="input !min-h-9 !w-auto !py-1 !text-xs"
            value=""
            disabled={batchBusy || picked.size === 0}
            onChange={(e) => { const value = e.target.value as EventItem['type'] | ''; if (value) void batchType(value); }}
          >
            <option value="">Tipo…</option>
            {(Object.keys(typeMeta) as EventItem['type'][]).map((type) => <option key={type} value={type}>{typeMeta[type].label}</option>)}
          </select>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={batchExport} disabled={batchBusy || picked.size === 0}>
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> Exportar .ics
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs text-[var(--danger)]" onClick={() => setBatchConfirmDelete(true)} disabled={batchBusy || picked.size === 0}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
          </button>
        </BatchBar>
      )}

      <ConfirmDialog
        open={batchConfirmDelete}
        tone="danger"
        title="Excluir eventos selecionados?"
        description={`${picked.size} ${picked.size === 1 ? 'evento vai' : 'eventos vão'} para as exclusões recentes. Logo após a exclusão você pode desfazer pelo botão “Desfazer”.`}
        confirmLabel="Excluir selecionados"
        busy={batchBusy}
        onCancel={() => setBatchConfirmDelete(false)}
        onConfirm={() => void runBatchDelete()}
      />
    </div>
  );
}

function EventForm({ initial, defaultDate, onCancel, onSubmit, onDirtyChange }: {
  initial: EventItem | null;
  defaultDate: string;
  onCancel: () => void;
  onSubmit: (v: FormValues) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors, isDirty } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial ? {
      title: initial.title, type: initial.type, startDate: initial.startDate,
      startTime: initial.startTime ?? '', endTime: initial.endTime ?? '',
      location: initial.location, description: initial.description,
    } : { title: '', type: 'appointment', startDate: defaultDate, startTime: '', endTime: '', location: '', description: '' },
  });

  useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);

  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { setSubmitting(true); try { await onSubmit(v); } finally { setSubmitting(false); } })}>
      <Field label="Título" htmlFor="ev-title" required error={errors.title?.message}>
        <input className="input" placeholder="Ex.: Prova de matemática" {...register('title')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ev-type">Tipo</label>
          <select id="ev-type" className="input" {...register('type')}>
            <option value="class">Aula</option>
            <option value="exam">Prova</option>
            <option value="assignment">Trabalho</option>
            <option value="appointment">Compromisso</option>
            <option value="workout">Treino</option>
            <option value="personal">Pessoal</option>
            <option value="other">Outro</option>
          </select>
        </div>
        <Field label="Data" htmlFor="ev-date" required error={errors.startDate?.message}>
          <input type="date" className="input" {...register('startDate')} />
        </Field>
        <div>
          <label className="label" htmlFor="ev-start">Início</label>
          <input id="ev-start" type="time" className="input" {...register('startTime')} />
        </div>
        <div>
          <label className="label" htmlFor="ev-end">Fim</label>
          <input id="ev-end" type="time" className="input" {...register('endTime')} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="ev-loc">Local</label>
        <input id="ev-loc" className="input" placeholder="Sala, endereço ou link" {...register('location')} />
      </div>
      <div>
        <label className="label" htmlFor="ev-desc">Descrição</label>
        <textarea id="ev-desc" className="input min-h-[80px] resize-y py-3" {...register('description')} />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Criar evento'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}
