import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEventStore, addDays } from '@/stores/eventStore';
import type { EventItem } from '@/types';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { EmptyState, Field, PageHeader, Segmented, SkeletonList } from '@/components/ui';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { StatusMessage } from '@/components/ui';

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

  const [selected, setSelected] = useState(todayISO());
  const [view, setView] = useState<'day' | 'week'>('day');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EventItem | null>(null);
  const save = useSaveStatus();

  const weekStart = useMemo(() => {
    const d = new Date(selected + 'T00:00:00');
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [selected]);

  const rangeFrom = view === 'week' ? weekStart : selected;
  const rangeTo = view === 'week' ? addDays(weekStart, 6) : selected;

  useEffect(() => {
    void loadRange(rangeFrom, rangeTo);
  }, [rangeFrom, rangeTo, loadRange]);

  const dayEvents = useMemo(
    () => events.filter((e) => e.startDate === selected).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99')),
    [events, selected],
  );

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Planejamento"
        title="Agenda"
        description="Compromissos, aulas e prazos em uma linha do tempo clara."
        actions={(
          <button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }} aria-expanded={formOpen || !!editing}>
            Novo evento
          </button>
        )}
      />

      <div className="card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-1.5">
            <button type="button" className="icon-btn" onClick={() => setSelected(addDays(selected, view === 'week' ? -7 : -1))} aria-label={view === 'week' ? 'Semana anterior' : 'Dia anterior'}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-sm font-semibold">
                {view === 'day' ? formatDateBR(selected) : `${formatDateBR(weekStart)} — ${formatDateBR(addDays(weekStart, 6))}`}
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
            <button type="button" className="icon-btn" onClick={() => setSelected(addDays(selected, view === 'week' ? 7 : 1))} aria-label={view === 'week' ? 'Próxima semana' : 'Próximo dia'}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <Segmented
            label="Visualização da agenda"
            value={view}
            onChange={setView}
            options={[{ value: 'day', label: 'Dia' }, { value: 'week', label: 'Semana' }]}
          />
        </div>
      </div>

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{editing ? 'Editar evento' : 'Novo evento'}</h2>
            <button className="btn-ghost text-xs" onClick={() => { setFormOpen(false); setEditing(null); }}>Fechar</button>
          </div>
          <EventForm
            initial={editing}
            defaultDate={selected}
            onCancel={() => { setFormOpen(false); setEditing(null); }}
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
                if (editing) await update(editing.id, payload);
                else await create(payload);
                setFormOpen(false);
                setEditing(null);
                save.show(editing ? 'Evento atualizado.' : 'Evento criado.', 'ok');
              } catch (err) {
                save.error(err, 'Não foi possível salvar o evento. Tente de novo.');
              }
            }}
          />
        </div>
      )}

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
                      <button className="btn-ghost px-2 py-1 text-xs" onClick={() => { setEditing(ev); setFormOpen(true); }}>Editar</button>
                      <button className="btn-ghost px-2 py-1 text-xs text-[var(--danger)] hover:text-[var(--danger)]"
                        onClick={async () => { if (confirm(`Excluir "${ev.title}"?`)) await remove(ev.id); }}>Excluir</button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:px-0 md:grid-cols-7">
          {weekDays.map((d) => {
            const list = events.filter((e) => e.startDate === d).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
            const isToday = d === todayISO();
            return (
              <div key={d} className={cn('card-flat w-[152px] shrink-0 snap-start p-3 sm:w-auto', isToday && 'border-[color-mix(in_srgb,var(--accent)_35%,transparent)]')}>
                <button className="w-full text-left" onClick={() => { setSelected(d); setView('day'); }}>
                  <p className={cn('text-xs font-semibold uppercase tracking-wide', isToday ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]')}>
                    {new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(new Date(d + 'T00:00:00')).replace('.', '')}
                  </p>
                  <p className={cn('mt-1 text-lg font-semibold', isToday && 'text-[var(--accent)]')}>{d.slice(8, 10)}</p>
                </button>
                <div className="mt-2 space-y-1.5">
                  {list.length === 0 && <p className="text-[11px] text-[var(--text-soft)]">Livre</p>}
                  {list.slice(0, 4).map((ev) => (
                    <div key={ev.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg-muted)] px-2 py-1.5">
                      <p className="truncate text-[11px] font-medium">{ev.startTime ? `${ev.startTime.slice(0, 5)} ` : ''}{ev.title}</p>
                    </div>
                  ))}
                  {list.length > 4 && <p className="text-[11px] text-[var(--text-soft)]">+{list.length - 4} mais</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EventForm({ initial, defaultDate, onCancel, onSubmit }: {
  initial: EventItem | null;
  defaultDate: string;
  onCancel: () => void;
  onSubmit: (v: FormValues) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial ? {
      title: initial.title, type: initial.type, startDate: initial.startDate,
      startTime: initial.startTime ?? '', endTime: initial.endTime ?? '',
      location: initial.location, description: initial.description,
    } : { title: '', type: 'appointment', startDate: defaultDate, startTime: '', endTime: '', location: '', description: '' },
  });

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
