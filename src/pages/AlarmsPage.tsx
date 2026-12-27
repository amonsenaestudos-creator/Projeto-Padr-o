import { useEffect, useState } from 'react';
import { useAlarmStore } from '@/stores/alarmStore';
import { isNativeAlarmRuntime, nextTriggerFor, validateAlarmOnDate } from '@/services/alarms';
import type { AlarmRow, AlarmInput, ScheduleOutcome } from '@/services/alarms';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { SkeletonList, PageHeader } from '@/components/ui';

const dayShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function repeatLabel(onDate: string | null, days: number[] | null): string {
  if (onDate) return `${formatDateBR(onDate)} (data específica, uma vez)`;
  if (!days || days.length === 0) return 'Uma vez (próxima ocorrência)';
  if (days.length === 7) return 'Todos os dias';
  const sorted = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (sorted.join(',') === '1,2,3,4,5') return 'Segunda a sexta';
  if (sorted.join(',') === '0,6') return 'Fins de semana';
  return sorted.map((d) => dayShort[d]).join(', ');
}

function outcomeText(o: ScheduleOutcome | undefined, alarm: AlarmRow): string | null {
  if (!o) return null;
  switch (o.status) {
    case 'scheduled': return `Agendado no Android (${o.count} ${o.count === 1 ? 'disparo' : 'disparos'}).`;
    case 'disabled': return 'Alarme desativado.';
    case 'expired': return o.reason;
    case 'unsupported': return alarm.enabled ? 'Salvo, mas não dispara no navegador. Use o app Android para alarmes reais.' : 'Alarme desativado.';
    case 'denied': return o.reason;
    case 'error': return o.reason;
  }
}

export function AlarmsPage() {
  const alarms = useAlarmStore((s) => s.alarms);
  const loading = useAlarmStore((s) => s.loading);
  const status = useAlarmStore((s) => s.status);
  const lastTest = useAlarmStore((s) => s.lastTest);
  const load = useAlarmStore((s) => s.load);
  const create = useAlarmStore((s) => s.create);
  const update = useAlarmStore((s) => s.update);
  const remove = useAlarmStore((s) => s.remove);
  const toggle = useAlarmStore((s) => s.toggle);
  const sendTest = useAlarmStore((s) => s.sendTest);

  const native = isNativeAlarmRuntime();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AlarmRow | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => { void load(); }, [load]);

  const closeForm = () => { setFormOpen(false); setEditing(null); };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sistema"
        title="Alarmes"
        description="Organize horários fixos com alarmes nativos do Android."
        actions={(
          <button className="btn-primary self-start sm:self-auto" onClick={() => { setEditing(null); setFormOpen(true); }}>Novo alarme</button>
        )}
      />

      {native ? (
        <div className="rounded-[16px] border border-[color-mix(in_srgb,var(--accent)_28%,var(--border))] bg-[var(--accent-muted)] p-4 text-sm leading-6 text-[var(--text)]">
          <p className="font-medium">Alarmes nativos ativos neste aparelho</p>
          <p className="mt-1 text-[var(--text-muted)]">
            Ao salvar, o alarme é agendado no Android via notificações locais. Permita notificações quando solicitado. Teste no aparelho físico e desative a otimização de bateria se algum alarme atrasar.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button className="btn-secondary" onClick={() => void sendTest()}>Enviar notificação de teste</button>
            {lastTest && (
              <span className="text-xs text-[var(--text-muted)]">
                {lastTest.status === 'scheduled'
                  ? 'Teste agendado para daqui a 5 segundos.'
                  : lastTest.status === 'disabled' ? 'Teste indisponível.' : lastTest.reason}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-[16px] border border-[color-mix(in_srgb,var(--warn)_30%,var(--border))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-4 text-sm leading-6">
          <p className="font-medium">Você está no navegador (PC)</p>
          <p className="mt-1 text-[var(--text-muted)]">
            Os alarmes ficam salvos no banco local, mas <span className="font-medium text-[var(--text)]">não disparam no navegador</span>. O disparo real acontece somente no app Android instalado no aparelho. Nada aqui simula um alarme do celular.
          </p>
        </div>
      )}

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Cadastro'}</p>
              <h2 className="mt-1.5 text-lg font-semibold">{editing ? 'Editar alarme' : 'Novo alarme'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={closeForm}>Fechar</button>
          </div>
          <AlarmForm
            initial={editing}
            onCancel={closeForm}
            onSubmit={async (input) => {
              if (editing) await update(editing.id, input);
              else await create(input);
              closeForm();
            }}
          />
        </div>
      )}

      {loading && <div role="status" aria-label="Carregando"><SkeletonList rows={2} /></div>}

      {!loading && alarms.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-base font-semibold">Nenhum alarme cadastrado</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
            Crie um alarme para acordar, iniciar os estudos ou lembrar de uma pausa. No Android ele dispara mesmo com o app fechado.
          </p>
          <button className="btn-primary mt-4" onClick={() => { setEditing(null); setFormOpen(true); }}>Criar primeiro alarme</button>
        </div>
      )}

      <div className="space-y-3">
        {alarms.map((alarm) => {
          const text = outcomeText(status[alarm.id], alarm);
          return (
            <article key={alarm.id} className={cn('card p-4 md:p-5', !alarm.enabled && 'opacity-75')}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-3">
                    <p className={cn('text-3xl font-semibold tracking-tight', alarm.enabled ? 'text-[var(--text)]' : 'text-[var(--text-muted)]')}>{alarm.time}</p>
                    <span className={cn('badge', alarm.enabled ? 'badge-ok' : 'badge-neutral')}>{alarm.enabled ? 'Ativo' : 'Desativado'}</span>
                  </div>
                  <p className="mt-1.5 text-[15px] font-medium">{alarm.label}</p>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {repeatLabel(alarm.onDate, alarm.weekdays)}{alarm.vibrate ? ' • vibração' : ' • sem vibração'}
                  </p>
                  {alarm.onDate && alarm.enabled && !nextTriggerFor(alarm) && (
                    <p className="mt-1 text-xs font-medium text-[var(--warn)]">A data deste alarme já passou. Edite para escolher outra.</p>
                  )}
                </div>

                <button
                  role="switch"
                  aria-checked={alarm.enabled}
                  aria-label={alarm.enabled ? `Desativar alarme ${alarm.label}` : `Ativar alarme ${alarm.label}`}
                  disabled={busyId === alarm.id}
                  onClick={async () => { setBusyId(alarm.id); try { await toggle(alarm); } finally { setBusyId(null); } }}
                  className={cn('relative h-8 w-14 shrink-0 rounded-full border transition-colors',
                    alarm.enabled ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border-strong)] bg-[var(--bg-muted)]')}
                >
                  <span className={cn('absolute top-1 h-5 w-5 rounded-full bg-[var(--bg-elev)] shadow transition-all',
                    alarm.enabled ? 'left-[30px]' : 'left-1')} />
                </button>
              </div>

              {text && (
                <p className={cn('mt-3 rounded-[12px] px-3 py-2 text-xs leading-5',
                  status[alarm.id]?.status === 'scheduled' ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'bg-[var(--bg-muted)] text-[var(--text-muted)]')}>
                  {text}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => { setEditing(alarm); setFormOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar</button>
                {confirmId === alarm.id ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                    <span>Excluir alarme?</span>
                    <button className="font-medium text-[var(--danger)] hover:underline" onClick={async () => { await remove(alarm.id); setConfirmId(null); }}>Sim</button>
                    <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmId(null)}>Não</button>
                  </span>
                ) : (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmId(alarm.id)}>Excluir</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function AlarmForm({ initial, onCancel, onSubmit }: { initial: AlarmRow | null; onCancel: () => void; onSubmit: (i: AlarmInput) => Promise<void> }) {
  const [label, setLabel] = useState(initial?.label ?? '');
  const [time, setTime] = useState(initial?.time ?? '07:00');
  const [mode, setMode] = useState<'once' | 'date' | 'days'>(initial?.onDate ? 'date' : initial?.weekdays && initial.weekdays.length ? 'days' : 'once');
  const [onDate, setOnDate] = useState(initial?.onDate ?? '');
  const [days, setDays] = useState<number[]>(initial?.weekdays ?? [1, 2, 3, 4, 5]);
  const [vibrate, setVibrate] = useState(initial?.vibrate ?? true);
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleDay = (d: number) => setDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) { setError('Dê um nome ao alarme (ex.: Acordar, Estudar).'); return; }
    if (!/^\d{2}:\d{2}$/.test(time)) { setError('Informe um horário válido.'); return; }
    if (mode === 'days' && days.length === 0) { setError('Escolha pelo menos um dia da semana.'); return; }
    if (mode === 'date') {
      const dateError = validateAlarmOnDate(onDate, time);
      if (dateError) { setError(dateError); return; }
    }
    setError(null); setSubmitting(true);
    try {
      await onSubmit({
        label: label.trim(), time,
        weekdays: mode === 'days' ? days : null,
        onDate: mode === 'date' ? onDate : null,
        enabled, vibrate, snoozeMinutes: initial?.snoozeMinutes ?? 10,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o alarme.');
    } finally { setSubmitting(false); }
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="al-label">Nome *</label>
          <input id="al-label" className="input" placeholder="Ex.: Acordar, Iniciar estudos" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="al-time">Horário *</label>
          <input id="al-time" type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} required />
        </div>
      </div>

      <div>
        <p className="label">Repetição</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={cn('chip', mode === 'once' && 'chip-active')} onClick={() => setMode('once')}>Uma vez</button>
          <button type="button" className={cn('chip', mode === 'date' && 'chip-active')} onClick={() => { setMode('date'); if (!onDate) setOnDate(todayISO()); }}>Data específica</button>
          <button type="button" className={cn('chip', mode === 'days' && 'chip-active')} onClick={() => setMode('days')}>Dias específicos</button>
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
          {mode === 'once' ? 'Dispara uma única vez na próxima ocorrência do horário.' : mode === 'date' ? 'Dispara uma única vez na data e no horário escolhidos. Ex.: 14/01 às 15:00.' : 'Repete toda semana nos dias escolhidos.'}
        </p>
      </div>

      {mode === 'date' && (
        <div className="sm:max-w-[240px]">
          <label className="label" htmlFor="al-date">Data do alarme *</label>
          <input id="al-date" type="date" className="input" min={todayISO()} value={onDate} onChange={(e) => setOnDate(e.target.value)} required />
          <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">
            {onDate ? `${formatDateBR(onDate)} às ${time}.` : 'Escolha uma data futura.'} No navegador o alarme fica salvo, mas não dispara com o app fechado; o disparo real é no app Android.
          </p>
        </div>
      )}

      {mode === 'days' && (
        <div>
          <p className="label">Dias da semana</p>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button type="button" key={d} onClick={() => toggleDay(d)} aria-pressed={days.includes(d)}
                className={cn('chip min-w-[52px] justify-center px-3', days.includes(d) && 'chip-active')}>
                {dayShort[d]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={vibrate} onChange={(e) => setVibrate(e.target.checked)} />
          Vibrar ao tocar
        </label>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Alarme ativo
        </label>
      </div>

      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Salvar alarme'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}
