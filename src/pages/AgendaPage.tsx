import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEventStore, addDays } from '@/stores/eventStore';
import type { EventItem } from '@/types';
import { cn, formatDateBR, todayISO } from '@/utils/date';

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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-title">Planejamento</p>
          <h1 className="page-title mt-2">Agenda</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">Compromissos, aulas e prazos em uma linha do tempo clara.</p>
        </div>
        <button className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}>Novo evento</button>
      </div>

      <div className="card p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2">
            <button className="icon-btn" onClick={() => setSelected(addDays(selected, view === 'week' ? -7 : -1))} aria-label="Anterior">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m15 18-6-6 6-6" /></svg>
            </button>
            <div className="min-w-[190px] text-center">
              <p className="text-sm font-semibold">
                {view === 'day' ? formatDateBR(selected) : `${formatDateBR(weekStart)} — ${formatDateBR(addDays(weekStart, 6))}`}
              </p>
              <button className="text-xs text-[var(--accent)] hover:underline" onClick={() => setSelected(todayISO())}>Ir para hoje</button>
            </div>
            <button className="icon-btn" onClick={() => setSelected(addDays(selected, view === 'week' ? 7 : 1))} aria-label="Próximo">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6" /></svg>
            </button>
          </div>
          <div className="flex gap-2">
            {(['day', 'week'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)}
                className={cn('rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                  view === v ? 'bg-[var(--accent-muted)] text-[var(--accent)] ring-1 ring-[color-mix(in_srgb,var(--accent)_30%,transparent)]' : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)]')}>
                {v === 'day' ? 'Dia' : 'Semana'}
              </button>
            ))}
          </div>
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
              if (editing) await update(editing.id, payload);
              else await create(payload);
              setFormOpen(false);
              setEditing(null);
            }}
          />
        </div>
      )}

      {view === 'day' ? (
        <div className="card p-5 md:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Programação de {formatDateBR(selected)}</h2>
            <span className="badge badge-neutral">{dayEvents.length} {dayEvents.length === 1 ? 'evento' : 'eventos'}</span>
          </div>

          {loading && <p className="mt-4 text-sm text-[var(--text-muted)]">Carregando agenda...</p>}

          {!loading && dayEvents.length === 0 && (
            <div className="mt-5 rounded-xl border border-dashed border-[var(--border)] p-6 text-center">
              <p className="text-sm font-medium">Nenhum evento neste dia</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">Adicione aulas, provas, compromissos ou treinos.</p>
              <button className="btn-secondary mt-4" onClick={() => { setEditing(null); setFormOpen(true); }}>Adicionar evento</button>
            </div>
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
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((d) => {
            const list = events.filter((e) => e.startDate === d).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
            const isToday = d === todayISO();
            return (
              <div key={d} className={cn('card-flat p-3', isToday && 'border-[color-mix(in_srgb,var(--accent) 35%,transparent)]')}>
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
      <div>
        <label className="label" htmlFor="ev-title">Título *</label>
        <input id="ev-title" className="input" placeholder="Ex.: Prova de matemática" {...register('title')} />
        {errors.title && <p className="mt-1 text-xs text-[var(--danger)]">{errors.title.message}</p>}
      </div>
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
        <div>
          <label className="label" htmlFor="ev-date">Data *</label>
          <input id="ev-date" type="date" className="input" {...register('startDate')} />
          {errors.startDate && <p className="mt-1 text-xs text-[var(--danger)]">{errors.startDate.message}</p>}
        </div>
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
