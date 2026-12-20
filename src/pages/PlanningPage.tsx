import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Clock, Coffee, ListChecks, Pencil, Plus, RotateCcw,
  Save, SkipForward, TimerReset, Trash2, TriangleAlert, X,
} from 'lucide-react';
import { useRoutineStore } from '@/stores/routineStore';
import { useEventStore } from '@/stores/eventStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  evaluateDayLoad, expandRoutineDay, type Conflict, type DayLoad, type RoutineOccurrence,
} from '@/services/routineEngine';
import type { RoutineActivityKind, RoutineWithActivities } from '@/types';
import type { RoutineInput } from '@/services/routines';
import { cn, formatDateBR, todayISO, weekdayName } from '@/utils/date';
import { Modal, ConfirmDialog, PageHeader } from '@/components/ui';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';

const kindLabel: Record<RoutineActivityKind, string> = {
  focus: 'Foco', study: 'Estudo', meal: 'Refeição', exercise: 'Exercício', rest: 'Descanso', custom: 'Outro',
};
const KIND_OPTIONS: RoutineActivityKind[] = ['focus', 'study', 'meal', 'exercise', 'rest', 'custom'];

const loadLabel: Record<DayLoad['level'], string> = {
  free: 'Dia tranquilo', balanced: 'Equilibrado', busy: 'Dia cheio', overloaded: 'Sobrecarga',
};
const loadTone: Record<DayLoad['level'], string> = {
  free: 'text-[var(--ok)]', balanced: 'text-[var(--accent)]', busy: 'text-[var(--warn)]', overloaded: 'text-[var(--danger)]',
};

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const toMin = (t: string): number => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const fmtMin = (total: number): string => {
  const c = Math.max(0, Math.min(24 * 60, total));
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
};
const hours = (min: number): string => `${Math.round((min / 60) * 10) / 10}h`;
const shortDate = (date: string): string => {
  const d = new Date(date + 'T00:00:00');
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
};
const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

type Tab = 'day' | 'week' | 'routines';

export function PlanningPage() {
  const routines = useRoutineStore((s) => s.routines);
  const logs = useRoutineStore((s) => s.logs);
  const loadedDate = useRoutineStore((s) => s.date);
  const loadRoutines = useRoutineStore((s) => s.load);
  const setLog = useRoutineStore((s) => s.setLog);
  const clearLog = useRoutineStore((s) => s.clearLog);
  const createRoutine = useRoutineStore((s) => s.create);
  const updateRoutine = useRoutineStore((s) => s.update);
  const removeRoutine = useRoutineStore((s) => s.remove);
  const setActive = useRoutineStore((s) => s.setActive);
  const events = useEventStore((s) => s.events);
  const loadEvents = useEventStore((s) => s.loadRange);
  const values = useSettingsStore((s) => s.values);

  const today = todayISO();
  const [tab, setTab] = useState<Tab>('day');
  const [date, setDate] = useState(today);
  const [editing, setEditing] = useState<RoutineWithActivities | null | 'new'>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [postponeFor, setPostponeFor] = useState<string | null>(null);
  const [postponeTime, setPostponeTime] = useState('08:00');
  const [error, setError] = useState<string | null>(null);

  const dayStart = values.day_start || '06:00';
  const sleepTime = values.sleep_time || '22:30';

  useEffect(() => {
    void loadRoutines(date);
  }, [date, loadRoutines]);

  const weekEnd = addDays(today, 6);
  useEffect(() => {
    if (tab === 'week') void loadEvents(today, weekEnd);
    else if (tab === 'routines') void loadEvents(today, addDays(today, 13));
    else void loadEvents(date, date);
  }, [tab, date, today, weekEnd, loadEvents]);

  const dayLogs = loadedDate === date ? logs : [];
  const dayOccurrences = useMemo(() => expandRoutineDay(routines, date, dayLogs), [routines, date, dayLogs]);
  const dayEvents = useMemo(
    () => events.filter((e) => e.startDate === date).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99')),
    [events, date],
  );
  const dayLoad = useMemo(
    () => evaluateDayLoad({ date, routines, routineLogs: dayLogs, events: dayEvents, dayStart, sleepTime }),
    [date, routines, dayLogs, dayEvents, dayStart, sleepTime],
  );
  const freeRanges = useMemo(() => computeFreeRanges(dayLoad, dayStart, sleepTime), [dayLoad, dayStart, sleepTime]);

  const weekDays = useMemo(() => {
    const result: Array<{ date: string; load: DayLoad; events: number; missed: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const dayEvs = events.filter((e) => e.startDate === d);
      const load = evaluateDayLoad({ date: d, routines, routineLogs: [], events: dayEvs, dayStart, sleepTime });
      result.push({ date: d, load, events: dayEvs.length, missed: load.occurrences.length });
    }
    return result;
  }, [today, events, routines, dayStart, sleepTime]);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    setError(null);
    try { await fn(); } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível concluir a ação.'); }
    finally { setBusyKey(null); }
  };

  const saveRoutine = async (input: RoutineInput) => {
    if (editing === 'new') await createRoutine(input);
    else if (editing) await updateRoutine(editing.id, input);
    setEditing(null);
  };

  const dateTitle = date === today
    ? `Hoje · ${capitalize(weekdayName(new Date(date + 'T00:00:00')))}`
    : `${capitalize(weekdayName(new Date(date + 'T00:00:00')))} · ${formatDateBR(date)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rotina"
        title="Planejamento"
        description="Rotinas fixas por dia da semana, sua carga real e os registros de cada atividade. Nada é alterado sem você marcar."
        actions={(
          <button type="button" className="btn-primary shrink-0" onClick={() => { setError(null); setEditing('new'); }}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Nova rotina
          </button>
        )}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented" role="tablist" aria-label="Seções do planejamento">
          <button role="tab" aria-selected={tab === 'day'} className={tab === 'day' ? 'is-active' : ''} onClick={() => setTab('day')}>
            <CalendarDays className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Meu dia
          </button>
          <button role="tab" aria-selected={tab === 'week'} className={tab === 'week' ? 'is-active' : ''} onClick={() => setTab('week')}>
            <CalendarRange className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Próximos 7 dias
          </button>
          <button role="tab" aria-selected={tab === 'routines'} className={tab === 'routines' ? 'is-active' : ''} onClick={() => setTab('routines')}>
            <ListChecks className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Rotinas ({routines.length})
          </button>
        </div>
        {tab === 'day' && (
          <div className="flex items-center gap-2">
            <button className="icon-btn !h-10 !w-10" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior"><ChevronLeft className="h-4 w-4" /></button>
            <button className={cn('btn-secondary !min-h-[40px] px-3 text-[13px]', date === today && 'pointer-events-none opacity-60')} onClick={() => setDate(today)}>Hoje</button>
            <button className="icon-btn !h-10 !w-10" onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia"><ChevronRight className="h-4 w-4" /></button>
          </div>
        )}
      </div>

      {error && <p className="callout callout-danger text-[var(--danger)]" role="alert">{error}</p>}

      {/* ------------------------------- Meu dia ------------------------------- */}
      {tab === 'day' && (
        <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
            <section className="card p-5 md:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="section-title">{dateTitle}</p>
                  <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Carga do dia</h2>
                </div>
                <span className={cn('text-2xl font-semibold tabular tracking-[-0.03em]', loadTone[dayLoad.level])}>{dayLoad.loadPct}%</span>
              </div>
              <div className="progress mt-3"><span style={{ width: `${Math.min(100, dayLoad.loadPct)}%` }} /></div>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                <span className={cn('font-medium', loadTone[dayLoad.level])}>{loadLabel[dayLoad.level]}</span> · {hours(dayLoad.plannedMinutes)} planejadas de {hours(dayLoad.availableMinutes)} disponíveis ({dayStart}–{sleepTime})
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <MiniStat label="Rotina" value={hours(dayLoad.routineMinutes)} />
                <MiniStat label="Compromissos" value={hours(dayLoad.eventMinutes)} />
                <MiniStat label="Livres" value={hours(Math.max(0, dayLoad.availableMinutes - dayLoad.plannedMinutes))} tone={dayLoad.level === 'overloaded' ? 'danger' : 'ok'} />
              </div>
            </section>

            <section className="card p-5 md:p-6">
              <p className="section-title">Atenção no dia</p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">
                {dayLoad.conflicts.length === 0 ? 'Sem conflitos de horário' : `${dayLoad.conflicts.length} ${dayLoad.conflicts.length === 1 ? 'conflito' : 'conflitos'} de horário`}
              </h2>
              {dayLoad.conflicts.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {dayLoad.conflicts.map((c, i) => (
                    <li key={i} className="flex items-start gap-2.5 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_26%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2.5 text-sm">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                      <span><span className="font-medium">{c.a.label}</span> × <span className="font-medium">{c.b.label}</span><span className="block text-xs text-[var(--text-muted)]">Sobreposição das {fmtMin(c.overlapStart)} às {fmtMin(c.overlapEnd)}</span></span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">As atividades da rotina e os compromissos do dia não se sobrepõem.</p>
              )}
              <div className="mt-4 flex flex-wrap gap-1.5">
                <span className="mr-1 text-xs font-medium text-[var(--text-muted)]">Períodos livres:</span>
                {freeRanges.length === 0 ? <span className="text-xs text-[var(--text-soft)]">nenhum com folga</span> : freeRanges.slice(0, 8).map((r) => (
                  <span key={`${r.start}-${r.end}`} className="badge badge-neutral tabular">{fmtMin(r.start)}–{fmtMin(r.end)}</span>
                ))}
              </div>
            </section>
          </div>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-4 md:px-6">
              <div>
                <p className="section-title">Rotina do dia</p>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Atividades planejadas</h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">{dayOccurrences.length} {dayOccurrences.length === 1 ? 'atividade' : 'atividades'}</span>
            </div>
            {dayOccurrences.length === 0 ? (
              <div className="p-5 md:p-6">
                <div className="empty-state">
                  <div className="empty-icon"><Coffee className="h-5 w-5" aria-hidden="true" /></div>
                  <p className="text-sm font-medium">Nenhuma atividade de rotina para este dia</p>
                  <p className="mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">Crie uma rotina com dias e horários, ou ative uma rotina existente na aba Rotinas.</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button className="btn-primary" onClick={() => { setError(null); setEditing('new'); }}><Plus className="h-4 w-4" aria-hidden="true" /> Nova rotina</button>
                    <button className="btn-secondary" onClick={() => setTab('routines')}>Ver rotinas</button>
                  </div>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {dayOccurrences.map((o) => (
                  <OccurrenceRow
                    key={o.key}
                    occurrence={o}
                    busy={busyKey === o.key}
                    postponeOpen={postponeFor === o.key}
                    postponeTime={postponeTime}
                    onPostponeTime={setPostponeTime}
                    onOpenPostpone={() => {
                      setPostponeTime(fmtMin(Math.min(23 * 60 + 30, o.effectiveEndMin)));
                      setPostponeFor(o.key);
                    }}
                    onCancelPostpone={() => setPostponeFor(null)}
                    onDone={() => void act(o.key, async () => { await setLog({ id: o.activity.id, routineId: o.routine.id }, date, 'done'); setPostponeFor(null); })}
                    onSkip={() => void act(o.key, async () => { await setLog({ id: o.activity.id, routineId: o.routine.id }, date, 'skipped'); setPostponeFor(null); })}
                    onPostpone={() => void act(o.key, async () => { await setLog({ id: o.activity.id, routineId: o.routine.id }, date, 'postponed', postponeTime); setPostponeFor(null); })}
                    onUndo={() => void act(o.key, async () => { await clearLog(o.activity.id, date); setPostponeFor(null); })}
                  />
                ))}
              </ul>
            )}
          </section>

          <section className="card p-5 md:p-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="section-title">Compromissos</p>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Agenda deste dia</h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">{dayEvents.length} {dayEvents.length === 1 ? 'evento' : 'eventos'}</span>
            </div>
            {dayEvents.length === 0 ? (
              <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">Nenhum compromisso cadastrado para este dia. Aulas, provas e outros eventos entram na carga automaticamente.</p>
            ) : (
              <ol className="mt-4 space-y-1">
                {dayEvents.map((ev) => {
                  const start = ev.startTime ? toMin(ev.startTime) : null;
                  return (
                    <li key={ev.id} className="grid grid-cols-[64px_1fr] items-start gap-3 rounded-[12px] py-2">
                      <span className="text-xs font-semibold tabular text-[var(--text-muted)]">{ev.startTime ? `${ev.startTime.slice(0, 5)}${ev.endTime ? `–${ev.endTime.slice(0, 5)}` : ''}` : 'Dia inteiro'}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{ev.title}</p>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {ev.type === 'class' ? 'Aula' : ev.type === 'exam' ? 'Prova' : ev.type === 'assignment' ? 'Trabalho' : ev.type === 'appointment' ? 'Compromisso' : ev.type === 'workout' ? 'Treino' : 'Pessoal'}
                          {ev.location ? ` · ${ev.location}` : ''}{start !== null && !ev.startTime ? '' : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      )}

      {/* ------------------------------ Próximos 7 dias ------------------------ */}
      {tab === 'week' && (
        <div className="space-y-5">
          <section className="card p-5 md:p-6">
            <p className="section-title">Visão semanal</p>
            <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Carga dos próximos 7 dias</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">Calculada com as rotinas ativas e os compromissos já cadastrados. Toque em um dia para ver e registrar as atividades.</p>
            <div className="mt-5 space-y-2.5">
              {weekDays.map((d) => {
                const pct = Math.min(100, d.load.loadPct);
                return (
                  <button
                    key={d.date}
                    onClick={() => { setDate(d.date); setTab('day'); }}
                    className="grid w-full grid-cols-[84px_1fr_auto] items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-3 text-left transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-muted)] sm:grid-cols-[120px_1fr_auto]"
                  >
                    <div>
                      <p className="text-sm font-medium">{d.date === today ? 'Hoje' : shortDate(d.date)}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{capitalize(weekdayName(new Date(d.date + 'T00:00:00')))}</p>
                    </div>
                    <div>
                      <div className="progress !h-2"><span style={{ width: `${pct}%` }} /></div>
                      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                        {d.missed} atividade{d.missed === 1 ? '' : 's'} de rotina · {d.events} compromisso{d.events === 1 ? '' : 's'} · {hours(d.load.plannedMinutes)} de {hours(d.load.availableMinutes)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn('text-sm font-semibold tabular', loadTone[d.load.level])}>{d.load.loadPct}%</p>
                      {d.load.conflicts.length > 0 && <p className="mt-0.5 text-[11px] font-medium text-[var(--danger)]">{d.load.conflicts.length} conflito{d.load.conflicts.length === 1 ? '' : 's'}</p>}
                      {d.load.level === 'overloaded' && d.load.conflicts.length === 0 && <p className="mt-0.5 text-[11px] font-medium text-[var(--danger)]">Sobrecarga</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* -------------------------------- Rotinas ------------------------------ */}
      {tab === 'routines' && (
        <div className="space-y-4">
          {routines.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><CalendarRange className="h-5 w-5" aria-hidden="true" /></div>
              <p className="text-sm font-medium">Você ainda não tem rotinas</p>
              <p className="mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
                Uma rotina é um conjunto de atividades com horário de início e fim, repetido nos dias da semana que você escolher. Ex.: bloco de estudo das 19h às 20h, de segunda a quinta.
              </p>
              <button className="btn-primary mt-4" onClick={() => { setError(null); setEditing('new'); }}><Plus className="h-4 w-4" aria-hidden="true" /> Criar primeira rotina</button>
            </div>
          ) : (
            routines.map((r) => (
              <section key={r.id} className={cn('card p-5 md:p-6', !r.active && 'opacity-70')}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold tracking-[-0.01em]">{r.title}</h2>
                      {!r.active && <span className="badge badge-neutral">Pausada</span>}
                      <span className="badge badge-neutral">{r.activities.length} atividade{r.activities.length === 1 ? '' : 's'}</span>
                    </div>
                    {r.description && <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{r.description}</p>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.daysOfWeek.length === 7 ? <span className="badge badge-info">Todos os dias</span> : r.daysOfWeek.map((d) => (
                        <span key={d} className="badge badge-neutral">{weekdayShort(d)}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-secondary !min-h-[40px] px-3 text-[13px]" onClick={() => void act(`active:${r.id}`, async () => { await setActive(r.id, !r.active); })} disabled={busyKey === `active:${r.id}`}>
                      {r.active ? 'Pausar' : 'Ativar'}
                    </button>
                    <button className="btn-secondary !min-h-[40px] px-3 text-[13px]" onClick={() => { setError(null); setEditing(r); }}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Editar
                    </button>
                    {confirmDeleteId === r.id ? (
                      <span className="inline-flex flex-wrap items-center gap-2 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-1.5 text-xs">
                        <span className="text-[var(--danger)]">Excluir rotina e registros?</span>
                        <button className="font-semibold text-[var(--danger)] hover:underline" disabled={busyKey === `del:${r.id}`} onClick={() => void act(`del:${r.id}`, async () => { await removeRoutine(r.id); setConfirmDeleteId(null); })}>Excluir</button>
                        <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmDeleteId(null)}>Cancelar</button>
                      </span>
                    ) : (
                      <button className="btn-ghost !min-h-[40px] px-3 text-[13px] text-[var(--danger)]" onClick={() => setConfirmDeleteId(r.id)}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
                      </button>
                    )}
                  </div>
                </div>
                <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                  {r.activities.map((a) => (
                    <li key={a.id} className="flex items-start gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
                      <span className="w-[86px] shrink-0 text-xs font-semibold tabular leading-5 text-[var(--text)]">{a.startTime}<span className="block font-normal text-[var(--text-soft)]">até {a.endTime}</span></span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{a.title}</p>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">{kindLabel[a.kind] ?? 'Outro'}{a.notes ? ` · ${a.notes}` : ''}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ))
          )}
        </div>
      )}

      {editing !== null && (
        <RoutineFormModal
          routine={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={saveRoutine}
        />
      )}
    </div>
  );
}

/* --------------------------------- partes ------------------------------- */

function weekdayShort(d: number): string {
  return ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d] ?? '';
}
function weekdayLong(d: number): string {
  return ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][d] ?? '';
}

function MiniStat({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'ok' | 'danger' }) {
  const cls = tone === 'ok' ? 'text-[var(--ok)]' : tone === 'danger' ? 'text-[var(--danger)]' : 'text-[var(--text)]';
  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
      <p className={cn('text-lg font-semibold tabular leading-none', cls)}>{value}</p>
      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{label}</p>
    </div>
  );
}

function computeFreeRanges(load: DayLoad, dayStart: string, sleepTime: string): Array<{ start: number; end: number }> {
  const start = toMin(dayStart);
  const end = Math.max(start + 60, toMin(sleepTime));
  const ranges = [
    ...load.occurrences.filter((o) => o.log?.status !== 'skipped').map((o) => ({ start: o.effectiveStartMin, end: o.effectiveEndMin })),
    ...load.eventRanges.map((r) => ({ start: r.start, end: r.end })),
  ].filter((r) => r.end > start && r.start < end).map((r) => ({ start: Math.max(start, r.start), end: Math.min(end, r.end) })).sort((a, b) => a.start - b.start);
  const free: Array<{ start: number; end: number }> = [];
  let cursor = start;
  for (const r of ranges) {
    if (r.start > cursor) free.push({ start: cursor, end: r.start });
    cursor = Math.max(cursor, r.end);
  }
  if (cursor < end) free.push({ start: cursor, end });
  return free.filter((r) => r.end - r.start >= 15);
}

function OccurrenceRow({
  occurrence: o, busy, postponeOpen, postponeTime, onPostponeTime, onOpenPostpone, onCancelPostpone, onDone, onSkip, onPostpone, onUndo,
}: {
  occurrence: RoutineOccurrence;
  busy: boolean;
  postponeOpen: boolean;
  postponeTime: string;
  onPostponeTime: (t: string) => void;
  onOpenPostpone: () => void;
  onCancelPostpone: () => void;
  onDone: () => void;
  onSkip: () => void;
  onPostpone: () => void;
  onUndo: () => void;
}) {
  const status = o.log?.status ?? null;
  const shifted = status === 'postponed';
  const done = status === 'done';
  const skipped = status === 'skipped';
  const statusLabel = done ? 'Feita' : skipped ? 'Ignorada' : shifted ? 'Adiada' : null;
  const badge = done ? 'badge-ok' : skipped ? 'badge-neutral' : shifted ? 'badge-warn' : '';
  return (
    <li className={cn('px-5 py-4 md:px-6', skipped && 'opacity-65')}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <button
            onClick={done ? onUndo : onDone}
            disabled={busy}
            aria-label={done ? `Desmarcar ${o.activity.title}` : `Marcar ${o.activity.title} como feita`}
            aria-pressed={done}
            className={cn(
              'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border-2 transition-all',
              done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] text-transparent hover:border-[var(--accent)] hover:bg-[var(--accent-muted)]',
            )}
          >
            <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className={cn('text-sm font-medium', (done || skipped) && 'text-[var(--text-muted)] line-through')}>{o.activity.title}</p>
              <span className="badge badge-neutral">{kindLabel[o.activity.kind] ?? 'Outro'}</span>
              {statusLabel && <span className={cn('badge', badge)}>{statusLabel}</span>}
            </div>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
              <Clock className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
              {o.routine.title} · {fmtMin(shifted ? o.effectiveStartMin : o.startMin)}–{fmtMin(shifted ? o.effectiveEndMin : o.endMin)} ({Math.round(((o.endMin - o.startMin) / 60) * 10) / 10}h)
              {shifted && <span> · adiada para {fmtMin(o.effectiveStartMin)}–{fmtMin(o.effectiveEndMin)}</span>}
            </p>
            {o.activity.notes && <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">{o.activity.notes}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-11 lg:shrink-0 lg:pl-0">
          {status && (
            <button className="btn-ghost !min-h-[38px] px-2.5 text-xs" onClick={onUndo} disabled={busy} title="Remover registro">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Desfazer
            </button>
          )}
          {!done && (
            <button className="btn-secondary !min-h-[38px] px-3 text-xs" onClick={onDone} disabled={busy}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Feita
            </button>
          )}
          {!skipped && (
            <button className="btn-secondary !min-h-[38px] px-3 text-xs" onClick={onSkip} disabled={busy}>
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" /> Ignorar
            </button>
          )}
          {!done && !skipped && !postponeOpen && (
            <button className="btn-secondary !min-h-[38px] px-3 text-xs" onClick={onOpenPostpone} disabled={busy}>
              <TimerReset className="h-3.5 w-3.5" aria-hidden="true" /> Adiar
            </button>
          )}
        </div>
      </div>

      {postponeOpen && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 pl-3 lg:ml-11">
          <label className="text-xs font-medium text-[var(--text-muted)]" htmlFor={`postpone-${o.key}`}>Novo horário de início:</label>
          <input id={`postpone-${o.key}`} type="time" className="input !min-h-[40px] !w-auto !py-1.5 text-sm" value={postponeTime} onChange={(e) => onPostponeTime(e.target.value)} />
          <button className="btn-primary !min-h-[40px] px-3 text-xs" onClick={onPostpone} disabled={busy || !postponeTime}>Adiar para {postponeTime}</button>
          <button className="btn-ghost !min-h-[40px] px-2.5 text-xs" onClick={onCancelPostpone} disabled={busy}>Cancelar</button>
        </div>
      )}
    </li>
  );
}

interface ActivityDraft { title: string; startTime: string; endTime: string; kind: RoutineActivityKind; notes: string }

function RoutineFormModal({ routine, onClose, onSave }: {
  routine: RoutineWithActivities | null;
  onClose: () => void;
  onSave: (input: RoutineInput) => Promise<void>;
}) {
  const [title, setTitle] = useState(routine?.title ?? '');
  const [description, setDescription] = useState(routine?.description ?? '');
  const [days, setDays] = useState<number[]>(routine?.daysOfWeek ?? [1, 2, 3, 4, 5]);
  const [activities, setActivities] = useState<ActivityDraft[]>(
    routine && routine.activities.length > 0
      ? routine.activities.map((a) => ({ title: a.title, startTime: a.startTime, endTime: a.endTime, kind: a.kind, notes: a.notes }))
      : [{ title: '', startTime: '08:00', endTime: '08:30', kind: 'focus', notes: '' }],
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const initial = useMemo(() => JSON.stringify({
    title: routine?.title ?? '',
    description: routine?.description ?? '',
    days: routine?.daysOfWeek ?? [1, 2, 3, 4, 5],
    activities: routine && routine.activities.length > 0
      ? routine.activities.map((a) => ({ title: a.title, startTime: a.startTime, endTime: a.endTime, kind: a.kind, notes: a.notes }))
      : [{ title: '', startTime: '08:00', endTime: '08:30', kind: 'focus', notes: '' }],
  }), [routine]);
  const dirty = useMemo(() => JSON.stringify({ title, description, days, activities }) !== initial, [title, description, days, activities, initial]);
  useUnsavedChanges(dirty && !saving);

  const requestClose = () => {
    if (saving || discardOpen) return;
    if (dirty) setDiscardOpen(true);
    else onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const toggleDay = (d: number) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  const updateActivity = (i: number, patch: Partial<ActivityDraft>) => setActivities((prev) => prev.map((a, idx) => (idx === i ? { ...a, ...patch } : a)));
  const addActivity = () => setActivities((prev) => {
    const last = prev[prev.length - 1];
    const start = last?.endTime ?? '08:00';
    const startMin = toMin(start);
    return [...prev, { title: '', startTime: start, endTime: fmtMin(Math.min(23 * 60 + 59, startMin + 30)), kind: 'focus' as RoutineActivityKind, notes: '' }];
  });
  const removeActivity = (i: number) => setActivities((prev) => prev.filter((_, idx) => idx !== i));

  const submit = async () => {
    const clean = activities.map((a) => ({ ...a, title: a.title.trim(), notes: a.notes.trim() }));
    if (!title.trim()) { setErr('Dê um nome à rotina.'); return; }
    if (days.length === 0) { setErr('Escolha pelo menos um dia da semana.'); return; }
    if (clean.length === 0) { setErr('Adicione pelo menos uma atividade.'); return; }
    for (const a of clean) {
      if (!a.title) { setErr('Toda atividade precisa de um título.'); return; }
      if (!/^\d{2}:\d{2}$/.test(a.startTime) || !/^\d{2}:\d{2}$/.test(a.endTime)) { setErr(`Informe início e fim válidos em "${a.title}".`); return; }
      if (a.endTime <= a.startTime) { setErr(`Em "${a.title}", o término precisa ser depois do início.`); return; }
    }
    setErr(null);
    setSaving(true);
    try {
      await onSave({ title: title.trim(), description: description.trim(), daysOfWeek: days, color: routine?.color ?? 'sage', active: routine?.active ?? true, activities: clean });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Não foi possível salvar a rotina.');
    } finally { setSaving(false); }
  };

  return (
    <>
    <Modal
      open
      onClose={requestClose}
      title={routine ? 'Editar rotina' : 'Nova rotina'}
      description="Defina os dias e as atividades. Horários sobrepostos são avisados no painel do dia."
      wide
      dismissible={!saving && !discardOpen}
    >
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="routine-title">Nome da rotina *</label>
            <input id="routine-title" className="input" placeholder="Ex.: Rotina de estudos da semana" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="routine-desc">Descrição (opcional)</label>
            <input id="routine-desc" className="input" placeholder="Objetivo ou observação curta" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
          </div>
          <fieldset>
            <legend className="label">Dias da semana *</legend>
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => toggleDay(d)}
                  className={cn('chip !min-h-[40px]', days.includes(d) && 'chip-active')}>
                  {weekdayShort(d)}
                  <span className="sr-only"> {weekdayLong(d)}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <div className="flex items-center justify-between gap-2">
              <legend className="label !mb-0">Atividades *</legend>
              <button type="button" className="btn-ghost !min-h-[36px] px-2.5 text-xs" onClick={addActivity}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Adicionar atividade</button>
            </div>
            <div className="mt-2 space-y-2.5">
              {activities.map((a, i) => (
                <div key={i} className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <label className="sr-only" htmlFor={`act-title-${i}`}>Título da atividade {i + 1}</label>
                      <input id={`act-title-${i}`} className="input !min-h-[42px] text-sm" placeholder={`Atividade ${i + 1} (ex.: Estudar matemática)`} value={a.title} onChange={(e) => updateActivity(i, { title: e.target.value })} maxLength={80} />
                    </div>
                    <button type="button" className="icon-btn !h-[42px] !w-[42px] text-[var(--danger)]" onClick={() => removeActivity(i)} aria-label={`Remover atividade ${i + 1}`} disabled={activities.length <= 1} title="Remover atividade">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]" htmlFor={`act-start-${i}`}>Início</label>
                      <input id={`act-start-${i}`} type="time" className="input !min-h-[42px] !py-1.5 text-sm" value={a.startTime} onChange={(e) => updateActivity(i, { startTime: e.target.value })} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]" htmlFor={`act-end-${i}`}>Fim</label>
                      <input id={`act-end-${i}`} type="time" className="input !min-h-[42px] !py-1.5 text-sm" value={a.endTime} onChange={(e) => updateActivity(i, { endTime: e.target.value })} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]" htmlFor={`act-kind-${i}`}>Tipo</label>
                      <select id={`act-kind-${i}`} className="input !min-h-[42px] !py-1.5 text-sm" value={a.kind} onChange={(e) => updateActivity(i, { kind: e.target.value as RoutineActivityKind })}>
                        {KIND_OPTIONS.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]" htmlFor={`act-notes-${i}`}>Observação</label>
                      <input id={`act-notes-${i}`} className="input !min-h-[42px] !py-1.5 text-sm" placeholder="Opcional" value={a.notes} onChange={(e) => updateActivity(i, { notes: e.target.value })} maxLength={80} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          {err && <p className="text-sm text-[var(--danger)]" role="alert">{err}</p>}

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
            <button type="button" className="btn-primary" onClick={() => void submit()} disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : routine ? 'Salvar alterações' : 'Criar rotina'}
            </button>
            <button type="button" className="btn-secondary" onClick={requestClose} disabled={saving}>Cancelar</button>
          </div>
        </div>
    </Modal>
    <ConfirmDialog
      open={discardOpen}
      tone="danger"
      title="Descartar alterações não salvas?"
      description="As mudanças nesta rotina ainda não foram salvas. Se fechar agora, elas serão perdidas."
      confirmLabel="Descartar e fechar"
      cancelLabel="Continuar editando"
      onCancel={() => setDiscardOpen(false)}
      onConfirm={() => { setDiscardOpen(false); onClose(); }}
    />
    </>
  );
}
