import { useEffect, useMemo, useState } from 'react';
import { useHabitStore } from '@/stores/habitStore';
import { consistency, currentStreak, isScheduledOn } from '@/services/habits';
import type { HabitWithLogs } from '@/types';
import { Check, HeartPulse } from 'lucide-react';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { EmptyState, PageHeader, SkeletonList, StatusMessage } from '@/components/ui';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import type { HabitInput } from '@/services/habits';

const categories = [
  ['personal', 'Pessoal'], ['study', 'Estudos'], ['workout', 'Treino'], ['home', 'Casa'], ['school', 'Escola'], ['other', 'Outros'],
] as const;
const weekdaysShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const emptyForm: HabitInput = { name: '', category: 'personal', time: null, weekdays: null, frequency: 'daily', targetCount: 1, reminderEnabled: false };

export function HabitsPage() {
  const habits = useHabitStore((s) => s.habits);
  const loading = useHabitStore((s) => s.loading);
  const load = useHabitStore((s) => s.load);
  const create = useHabitStore((s) => s.create);
  const update = useHabitStore((s) => s.update);
  const remove = useHabitStore((s) => s.remove);
  const toggleDay = useHabitStore((s) => s.toggleDay);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HabitWithLogs | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const save = useSaveStatus();
  const today = todayISO();

  useEffect(() => { void load(); }, [load]);

  const todayList = useMemo(
    () => habits.filter((h) => h.active && isScheduledOn(h, today)),
    [habits, today],
  );
  const doneToday = todayList.filter((h) => h.logs.some((l) => l.date === today && l.completed)).length;
  const otherList = habits.filter((h) => !todayList.some((t) => t.id === h.id));
  const pct = todayList.length > 0 ? Math.round((doneToday / todayList.length) * 100) : 0;
  const retomar = todayList.some((h) => {
    const cons = consistency(h);
    return cons !== null && cons < 40 && h.logs.some((l) => l.completed);
  });

  const closeForm = () => { setFormOpen(false); setEditing(null); };

  const toggle = async (h: HabitWithLogs) => {
    setBusyId(h.id);
    try { await toggleDay(h.id, today); } finally { setBusyId(null); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rotina"
        title="Hábitos"
        description="Construa consistência com passos pequenos. Um dia de cada vez."
        actions={(
          <button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }} aria-expanded={formOpen || !!editing}>
            Novo hábito
          </button>
        )}
      />

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Cadastro'}</p>
              <h2 className="mt-1.5 text-lg font-semibold">{editing ? 'Editar hábito' : 'Novo hábito'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={closeForm}>Fechar</button>
          </div>
          <HabitForm
            initial={editing}
            onCancel={closeForm}
            onSubmit={async (input) => {
              try {
                if (editing) await update(editing.id, input);
                else await create(input);
                closeForm();
                save.show(editing ? 'Hábito atualizado.' : 'Hábito criado.', 'ok');
              } catch (err) {
                save.error(err, 'Não foi possível salvar o hábito.');
              }
            }}
          />
          <StatusMessage className="mt-3" message={save.message} tone={save.tone} />
        </div>
      )}

      {todayList.length > 0 && (
        <section className="card p-5 md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="section-title">Hoje · {formatDateBR(today)}</p>
              <h2 className="mt-1.5 text-xl font-semibold">{doneToday} de {todayList.length} feitos</h2>
            </div>
            {pct === 100 && <span className="badge badge-completed">Dia completo</span>}
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Se um dia não der, tudo bem — recomece no próximo sem culpa.</p>
        </section>
      )}

      {loading && <div role="status" aria-label="Carregando hábitos"><SkeletonList rows={2} /></div>}

      {!loading && habits.length === 0 && (
        <EmptyState
          icon={HeartPulse}
          title="Nenhum hábito ainda"
          description="Comece com algo bem pequeno e possível, como beber um copo de água ou ler 5 minutos. Um hábito por vez já muda o dia."
          action={<button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}>Criar primeiro hábito</button>}
        />
      )}

      {todayList.length > 0 && (
        <section className="space-y-3">
          <div>
            <p className="section-title">Para hoje</p>
            <h2 className="mt-1.5 text-lg font-semibold">Marque o que já fez</h2>
          </div>
          {retomar && (
            <p className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] px-3.5 py-2.5 text-xs leading-5 text-[var(--text-muted)]">
              Algum hábito ficou para trás essa semana — retomar hoje vale mais que a sequência perdida. A consistência é medida por período, não por corrente inquebrável.
            </p>
          )}
          {todayList.map((h) => {
            const done = h.logs.some((l) => l.date === today && l.completed);
            const cons = consistency(h);
            const streak = currentStreak(h);
            return (
              <article key={h.id} className={cn('card p-4 md:p-5 transition-colors', done && 'border-[color-mix(in_srgb,var(--accent)_35%,var(--border))]')}>
                <div className="flex items-start gap-3">
                  <button
                    className={cn('mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-2 transition-colors',
                      done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] bg-[var(--bg-muted)] hover:border-[var(--accent)]')}
                    aria-label={done ? `Desmarcar ${h.name}` : `Concluir ${h.name}`}
                    aria-pressed={done}
                    disabled={busyId === h.id}
                    onClick={() => void toggle(h)}
                  >
                    {done && <Check className="h-5 w-5" strokeWidth={2.8} aria-hidden="true" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <h3 className={cn('text-[15px] font-semibold', done && 'text-[var(--text-muted)] line-through')}>{h.name}</h3>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {h.time ? `${h.time.slice(0, 5)} • ` : ''}{categories.find((c) => c[0] === h.category)?.[1] ?? 'Pessoal'}
                          {h.frequency === 'weekly' && h.weekdays?.length ? ` • ${h.weekdays.slice().sort().map((d) => weekdaysShort[d]).join(', ')}` : ' • todos os dias'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {streak >= 2 && (
                          <span className="badge badge-info" title="Dias previstos seguidos, sem contar hoje em aberto">{streak} dias seguidos</span>
                        )}
                        <span className={cn('badge', cons !== null && cons >= 70 ? 'badge-completed' : 'badge-neutral')}>
                          {cons === null ? 'Sem histórico' : `${cons}% em 30 dias`}
                        </span>
                      </div>
                    </div>

                    {h.reminderEnabled && (
                      <p className="mt-2 text-xs text-[var(--text-soft)]">Lembrete planejado — notificações nativas chegam na Fase 6.</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => { setEditing(h); setFormOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar</button>
                      {confirmId === h.id ? (
                        <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                          <span>Excluir hábito e histórico?</span>
                          <button className="font-medium text-[var(--danger)] hover:underline" onClick={async () => { await remove(h.id); setConfirmId(null); }}>Sim</button>
                          <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmId(null)}>Não</button>
                        </span>
                      ) : (
                        <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmId(h.id)}>Excluir</button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {otherList.length > 0 && (
        <section className="space-y-3">
          <div>
            <p className="section-title">Outros dias</p>
            <h2 className="mt-1.5 text-lg font-semibold">Fora da programação de hoje</h2>
          </div>
          {otherList.map((h) => {
            const cons = consistency(h);
            return (
              <article key={h.id} className="card-flat p-4 opacity-85">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold">{h.name}</h3>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {h.time ? `${h.time.slice(0, 5)} • ` : ''}
                      {h.frequency === 'weekly' && h.weekdays?.length ? h.weekdays.slice().sort().map((d) => weekdaysShort[d]).join(', ') : 'todos os dias'}
                      {cons !== null ? ` • ${cons}% em 30 dias` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => { setEditing(h); setFormOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar</button>
                    {confirmId === h.id ? (
                      <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                        <button className="font-medium text-[var(--danger)] hover:underline" onClick={async () => { await remove(h.id); setConfirmId(null); }}>Excluir?</button>
                        <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmId(null)}>Não</button>
                      </span>
                    ) : (
                      <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmId(h.id)}>Excluir</button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

function HabitForm({ initial, onCancel, onSubmit }: { initial: HabitWithLogs | null; onCancel: () => void; onSubmit: (i: HabitInput) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'personal');
  const [time, setTime] = useState(initial?.time ?? '');
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>(initial?.frequency ?? 'daily');
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? [1, 2, 3, 4, 5]);
  const [targetCount, setTargetCount] = useState(String(initial?.targetCount ?? 1));
  const [reminderEnabled, setReminderEnabled] = useState(initial?.reminderEnabled ?? false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleDaySel = (d: number) => setWeekdays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Dê um nome ao hábito.'); return; }
    if (frequency === 'weekly' && weekdays.length === 0) { setError('Escolha pelo menos um dia da semana.'); return; }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(), category, time: time || null,
        weekdays: frequency === 'weekly' ? weekdays : null,
        frequency, targetCount: Math.max(1, Number(targetCount) || 1), reminderEnabled,
      });
    } finally { setSubmitting(false); }
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="hb-name">Nome *</label>
          <input id="hb-name" className="input" placeholder="Ex.: Ler 5 minutos" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </div>
        <div>
          <label className="label" htmlFor="hb-cat">Categoria</label>
          <select id="hb-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="hb-time">Horário (opcional)</label>
          <input id="hb-time" type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="hb-freq">Frequência</label>
          <select id="hb-freq" className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as 'daily' | 'weekly')}>
            <option value="daily">Todos os dias</option>
            <option value="weekly">Dias específicos</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="hb-target">Meta por dia (vezes)</label>
          <input id="hb-target" className="input" inputMode="numeric" value={targetCount} onChange={(e) => setTargetCount(e.target.value)} />
        </div>
      </div>

      {frequency === 'weekly' && (
        <div>
          <p className="label">Dias da semana</p>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button type="button" key={d} onClick={() => toggleDaySel(d)}
                className={cn('chip min-w-[52px] px-3', weekdays.includes(d) && 'chip-active')}
                aria-pressed={weekdays.includes(d)}>
                {weekdaysShort[d]}
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3.5">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={reminderEnabled} onChange={(e) => setReminderEnabled(e.target.checked)} />
        <span>
          <span className="block text-sm font-medium">Quero lembrete neste horário</span>
          <span className="mt-0.5 block text-xs leading-5 text-[var(--text-muted)]">A preferência fica salva. O disparo real de notificações será ativado na Fase 6 (Android).</span>
        </span>
      </label>

      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Criar hábito'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}

