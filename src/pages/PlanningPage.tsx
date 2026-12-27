import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Clock, Coffee, ListChecks, Pencil, Plus, RotateCcw,
  Save, SkipForward, Sparkles, TimerReset, Trash2, TriangleAlert, X,
} from 'lucide-react';
import { useRoutineStore } from '@/stores/routineStore';
import { useEventStore } from '@/stores/eventStore';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  evaluateDayLoad, expandRoutineDay, type Conflict, type DayLoad, type RoutineOccurrence,
} from '@/services/routineEngine';
import {
  RULE_KIND_LABEL, describeRule, minToClock, parseRoutineRules, parseRuleDecisions, proposeRuleBlocks,
  removeRuleDecision, ruleBlocksToPseudoRoutines, ruleDecisionKey, serializeRoutineRules, serializeRuleDecisions,
  setRuleDecision, validateAdjustedTime, validateRoutineRule,
  type RoutineRule, type RoutineRuleKind,
} from '@/services/routineRules';
import type { EventItem, RoutineActivityKind, RoutineWithActivities } from '@/types';
import type { RoutineInput } from '@/services/routines';
import { cn, createId, formatDateBR, todayISO, weekdayName } from '@/utils/date';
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

type Tab = 'day' | 'week' | 'routines' | 'rules';
type RuleDecisionAction = 'accepted' | 'adjusted' | 'ignored' | 'undo';

/** Faixas já ocupadas no dia (rotina fixa + compromissos com horário) para as regras não sobreporem. */
function busyRangesFor(dateStr: string, routines: RoutineWithActivities[], events: EventItem[]): Array<{ label: string; start: number; end: number }> {
  const occurrences = expandRoutineDay(routines, dateStr, []);
  const routineRanges = occurrences.map((o) => ({
    label: `${o.activity.title} (rotina)`, start: o.effectiveStartMin, end: o.effectiveEndMin,
  }));
  const eventRanges = events
    .filter((e) => e.startDate === dateStr && e.startTime)
    .map((e) => {
      const start = toMin(e.startTime as string);
      const end = e.endTime ? Math.max(start + 15, toMin(e.endTime)) : start + 60;
      return { label: e.title, start, end };
    });
  return [...routineRanges, ...eventRanges];
}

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
  const setSetting = useSettingsStore((s) => s.setSetting);

  const today = todayISO();
  const [tab, setTab] = useState<Tab>('day');
  const [date, setDate] = useState(today);
  const [editing, setEditing] = useState<RoutineWithActivities | null | 'new'>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [postponeFor, setPostponeFor] = useState<string | null>(null);
  const [postponeTime, setPostponeTime] = useState('08:00');
  const [error, setError] = useState<string | null>(null);
  const [editingRule, setEditingRule] = useState<RoutineRule | null | 'new'>(null);
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);
  const [adjustingRuleKey, setAdjustingRuleKey] = useState<string | null>(null);
  const [adjustStart, setAdjustStart] = useState('08:00');
  const [adjustEnd, setAdjustEnd] = useState('08:30');
  const [adjustError, setAdjustError] = useState<string | null>(null);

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

  const rules = useMemo(() => parseRoutineRules(values.routine_rules), [values.routine_rules]);
  const ruleDecisions = useMemo(() => parseRuleDecisions(values.routine_rule_decisions), [values.routine_rule_decisions]);

  const dayLogs = loadedDate === date ? logs : [];
  const dayOccurrences = useMemo(() => expandRoutineDay(routines, date, dayLogs), [routines, date, dayLogs]);
  const dayEvents = useMemo(
    () => events.filter((e) => e.startDate === date).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99')),
    [events, date],
  );
  const ruleProposal = useMemo(
    () => proposeRuleBlocks({ rules, date, decisions: ruleDecisions, busy: busyRangesFor(date, routines, events) }),
    [rules, date, ruleDecisions, routines, events],
  );
  const acceptedRuleRoutines = useMemo(() => ruleBlocksToPseudoRoutines(ruleProposal.blocks), [ruleProposal]);
  const dayLoad = useMemo(
    () => evaluateDayLoad({ date, routines: [...routines, ...acceptedRuleRoutines], routineLogs: dayLogs, events: dayEvents, dayStart, sleepTime }),
    [date, routines, acceptedRuleRoutines, dayLogs, dayEvents, dayStart, sleepTime],
  );
  const freeRanges = useMemo(() => computeFreeRanges(dayLoad, dayStart, sleepTime), [dayLoad, dayStart, sleepTime]);

  const weekDays = useMemo(() => {
    const result: Array<{ date: string; load: DayLoad; events: number; missed: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const dayEvs = events.filter((e) => e.startDate === d);
      const proposal = proposeRuleBlocks({ rules, date: d, decisions: ruleDecisions, busy: busyRangesFor(d, routines, events) });
      const accepted = ruleBlocksToPseudoRoutines(proposal.blocks);
      const load = evaluateDayLoad({ date: d, routines: [...routines, ...accepted], routineLogs: [], events: dayEvs, dayStart, sleepTime });
      result.push({ date: d, load, events: dayEvs.length, missed: load.occurrences.length });
    }
    return result;
  }, [today, events, routines, rules, ruleDecisions, dayStart, sleepTime]);

  const saveRules = async (next: RoutineRule[]) => {
    await setSetting('routine_rules', serializeRoutineRules(next));
  };
  const saveRuleDecisions = async (next: typeof ruleDecisions) => {
    await setSetting('routine_rule_decisions', serializeRuleDecisions(next));
  };
  const decideRule = async (ruleId: string, dateStr: string, action: RuleDecisionAction, times?: { startTime?: string | null; endTime?: string | null }) => {
    const key = ruleDecisionKey(ruleId, dateStr);
    setBusyKey(`rule:${key}`);
    setError(null);
    try {
      const next = action === 'undo'
        ? removeRuleDecision(ruleDecisions, ruleId, dateStr)
        : setRuleDecision(ruleDecisions, ruleId, dateStr, action, times);
      await saveRuleDecisions(next);
      setAdjustError(null);
      if (action !== 'accepted') setAdjustingRuleKey(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a decisão da regra.');
    } finally {
      setBusyKey(null);
    }
  };
  const saveRule = async (rule: RoutineRule) => {
    const exists = rules.some((r) => r.id === rule.id);
    await saveRules(exists ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule]);
    setEditingRule(null);
  };
  const toggleRule = async (rule: RoutineRule) => {
    setError(null);
    try {
      await saveRules(rules.map((r) => (r.id === rule.id ? { ...r, active: !r.active } : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a regra.');
    }
  };
  const deleteRule = async (id: string) => {
    setError(null);
    try {
      await saveRules(rules.filter((r) => r.id !== id));
      await saveRuleDecisions(ruleDecisions.filter((d) => d.ruleId !== id));
      setConfirmDeleteRuleId(null);
      if (adjustingRuleKey?.startsWith(`${id}:`)) setAdjustingRuleKey(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a regra.');
    }
  };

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
        description="Rotinas fixas, regras adaptativas por dia, mês, intervalo ou período do ano, sua carga real e os registros de cada atividade. Nada entra sozinho: blocos de regra têm origem visível e só valem depois de aceitos, ajustados ou ignorados."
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
          <button role="tab" aria-selected={tab === 'rules'} className={tab === 'rules' ? 'is-active' : ''} onClick={() => setTab('rules')}>
            <Sparkles className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Regras ({rules.length})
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

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-4 md:px-6">
              <div>
                <p className="section-title">Rotina adaptativa</p>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Regras de hoje</h2>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--text-muted)]">
                  Blocos sugeridos pelas suas regras para este dia. Nada entra na carga do dia até você aceitar ou ajustar; ignorar vale só para esta data.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">
                  {ruleProposal.blocks.length + ruleProposal.ignored.length} {ruleProposal.blocks.length + ruleProposal.ignored.length === 1 ? 'bloco' : 'blocos'}
                </span>
                <button type="button" className="btn-secondary !min-h-9 px-3 text-xs" onClick={() => { setError(null); setEditingRule('new'); }}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Nova regra
                </button>
              </div>
            </div>
            {rules.length === 0 ? (
              <p className="px-5 py-5 text-sm leading-6 text-[var(--text-muted)] md:px-6">
                Nenhuma regra criada ainda. Regras servem para blocos que não são fixos toda semana — por exemplo, “alongar toda segunda, quarta e sexta às 7h”, “revisar finanças todo dia 5” ou “estudar a cada 3 dias”. Crie em <button type="button" className="font-medium text-[var(--accent)] hover:underline" onClick={() => setTab('rules')}>Regras</button>.
              </p>
            ) : ruleProposal.blocks.length === 0 && ruleProposal.ignored.length === 0 && ruleProposal.skipped.length === 0 ? (
              <p className="px-5 py-5 text-sm leading-6 text-[var(--text-muted)] md:px-6">Nenhuma regra se aplica a este dia.</p>
            ) : (
              <>
                {(ruleProposal.blocks.length > 0 || ruleProposal.ignored.length > 0) && (
                  <ul className="divide-y divide-[var(--border)]">
                    {ruleProposal.blocks.map((b) => {
                      const key = ruleDecisionKey(b.rule.id, date);
                      const busy = busyKey === `rule:${key}`;
                      const adjusting = adjustingRuleKey === key;
                      const statusLabel = b.status === 'accepted' ? 'Aceito' : b.status === 'adjusted' ? 'Ajustado' : 'Sugerido';
                      const statusBadge = b.status === 'accepted' ? 'badge-ok' : b.status === 'adjusted' ? 'badge-warn' : 'badge-info';
                      return (
                        <li key={key} className={cn('px-5 py-4 md:px-6', b.status === 'adjusted' && 'bg-[var(--bg-subtle)]')}>
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium">{b.rule.title}</p>
                                <span className={cn('badge', statusBadge)}>{statusLabel}</span>
                                <span className="badge badge-neutral">{kindLabel[b.rule.activityKind] ?? 'Outro'}</span>
                              </div>
                              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                                <Clock className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                                {minToClock(b.startMin)}–{minToClock(b.endMin)} ({hours(b.endMin - b.startMin)})
                                {b.status === 'adjusted' && <span> · original {minToClock(b.baseStartMin)}–{minToClock(b.baseEndMin)}</span>}
                              </p>
                              <p className="mt-0.5 text-xs leading-5 text-[var(--text-soft)]">{b.origin}</p>
                              {b.rule.notes && <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">{b.rule.notes}</p>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                              {b.status === 'suggested' && (
                                <button type="button" className="btn-primary !min-h-[38px] px-3 text-xs" disabled={busy} onClick={() => void decideRule(b.rule.id, date, 'accepted')}>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Aceitar
                                </button>
                              )}
                              {!adjusting && (
                                <button
                                  type="button" className="btn-secondary !min-h-[38px] px-3 text-xs" disabled={busy}
                                  onClick={() => {
                                    setAdjustingRuleKey(key); setAdjustError(null);
                                    setAdjustStart(minToClock(b.startMin)); setAdjustEnd(minToClock(b.endMin));
                                  }}
                                >
                                  <TimerReset className="h-3.5 w-3.5" aria-hidden="true" /> Ajustar
                                </button>
                              )}
                              <button type="button" className="btn-ghost !min-h-[38px] px-2.5 text-xs" disabled={busy} onClick={() => void decideRule(b.rule.id, date, 'ignored')}>
                                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" /> Ignorar
                              </button>
                              {b.decision && (
                                <button type="button" className="btn-ghost !min-h-[38px] px-2.5 text-xs" disabled={busy} onClick={() => void decideRule(b.rule.id, date, 'undo')}>
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Desfazer
                                </button>
                              )}
                            </div>
                          </div>
                          {adjusting && (
                            <div className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                              <div className="flex flex-wrap items-end gap-2">
                                <div>
                                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]" htmlFor={`rule-adj-start-${b.rule.id}`}>Novo início</label>
                                  <input id={`rule-adj-start-${b.rule.id}`} type="time" className="input !min-h-[40px] !w-auto !py-1.5 text-sm" value={adjustStart} onChange={(e) => { setAdjustStart(e.target.value); setAdjustError(null); }} />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]" htmlFor={`rule-adj-end-${b.rule.id}`}>Novo fim</label>
                                  <input id={`rule-adj-end-${b.rule.id}`} type="time" className="input !min-h-[40px] !w-auto !py-1.5 text-sm" value={adjustEnd} onChange={(e) => { setAdjustEnd(e.target.value); setAdjustError(null); }} />
                                </div>
                                <button
                                  type="button" className="btn-primary !min-h-[40px] px-3 text-xs" disabled={busy}
                                  onClick={() => {
                                    const timeError = validateAdjustedTime(adjustStart, adjustEnd);
                                    if (timeError) { setAdjustError(timeError); return; }
                                    void decideRule(b.rule.id, date, 'adjusted', { startTime: adjustStart, endTime: adjustEnd });
                                  }}
                                >
                                  Salvar ajuste
                                </button>
                                <button type="button" className="btn-ghost !min-h-[40px] px-2.5 text-xs" disabled={busy} onClick={() => { setAdjustingRuleKey(null); setAdjustError(null); }}>
                                  Cancelar
                                </button>
                              </div>
                              <p className="mt-2 text-[11px] leading-4 text-[var(--text-soft)]">
                                O ajuste vale só para {formatDateBR(date)}. Se o novo horário cruzar rotina, compromisso ou outra regra, ele aparece em “não sugeridas” abaixo.
                              </p>
                              {adjustError && <p className="mt-1.5 text-xs text-[var(--danger)]" role="alert">{adjustError}</p>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                    {ruleProposal.ignored.map((ig) => {
                      const busy = busyKey === `rule:${ruleDecisionKey(ig.rule.id, date)}`;
                      return (
                        <li key={`ignored:${ig.rule.id}`} className="px-5 py-4 opacity-75 md:px-6">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium line-through">{ig.rule.title}</p>
                                <span className="badge badge-neutral">Ignorado</span>
                              </div>
                              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                                {minToClock(ig.startMin)}–{minToClock(ig.endMin)} · regra mantida, só não vale em {formatDateBR(date)}.
                              </p>
                              <p className="mt-0.5 text-xs leading-5 text-[var(--text-soft)]">{ig.origin}</p>
                            </div>
                            <button type="button" className="btn-ghost !min-h-[38px] px-2.5 text-xs" disabled={busy} onClick={() => void decideRule(ig.rule.id, date, 'undo')}>
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Desfazer
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {ruleProposal.skipped.length > 0 && (
                  <div className="border-t border-[var(--border)] bg-[var(--bg-subtle)] px-5 py-3 md:px-6">
                    <p className="text-xs font-medium text-[var(--text-muted)]">Regras não sugeridas hoje (sem sobreposição):</p>
                    <ul className="mt-1.5 space-y-1 text-xs leading-5 text-[var(--text-soft)]">
                      {ruleProposal.skipped.map((s) => (
                        <li key={`skip:${s.rule.id}`}><span className="font-medium text-[var(--text-muted)]">{s.rule.title}</span> — {s.reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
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

      {/* ----------------------------- Regras adaptativas ----------------------- */}
      {tab === 'rules' && (
        <div className="space-y-4">
          <section className="card p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="section-title">Rotina adaptativa</p>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Regras por dia, mês, intervalo ou período</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                  Use regras para blocos que não são fixos toda semana: dias da semana escolhidos, dia do mês (ex.: todo dia 5), a cada N dias a partir de uma data ou um período do ano (ex.: verão). Cada regra pode ter exceções em datas específicas. Na aba Meu dia, os blocos aparecem com a origem e você aceita, ajusta o horário ou ignora só aquele dia. Regras que cruzariam rotina, compromisso ou outra regra não são sugeridas.
                </p>
              </div>
              <button type="button" className="btn-primary shrink-0" onClick={() => { setError(null); setEditingRule('new'); }}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Nova regra
              </button>
            </div>
          </section>

          {rules.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Sparkles className="h-5 w-5" aria-hidden="true" /></div>
              <p className="text-sm font-medium">Você ainda não tem regras adaptativas</p>
              <p className="mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
                Exemplo: “Alongar às 7h toda segunda, quarta e sexta” ou “Revisar finanças às 20h no dia 5 de cada mês”. Nada é adicionado ao seu dia sem você aceitar.
              </p>
              <button type="button" className="btn-primary mt-4" onClick={() => { setError(null); setEditingRule('new'); }}>
                <Plus className="h-4 w-4" aria-hidden="true" /> Criar primeira regra
              </button>
            </div>
          ) : rules.map((r) => (
            <section key={r.id} className={cn('card p-5 md:p-6', !r.active && 'opacity-70')}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold tracking-[-0.01em]">{r.title}</h2>
                    {!r.active && <span className="badge badge-neutral">Pausada</span>}
                    <span className="badge badge-info">{RULE_KIND_LABEL[r.kind]}</span>
                    <span className="badge badge-neutral">{kindLabel[r.activityKind] ?? 'Outro'}</span>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{describeRule(r)}</p>
                  <p className="mt-0.5 text-xs leading-5 text-[var(--text-soft)]">
                    Horário: {r.startTime}–{r.endTime}{r.notes ? ` · ${r.notes}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary !min-h-[40px] px-3 text-[13px]" onClick={() => void toggleRule(r)}>
                    {r.active ? 'Pausar' : 'Ativar'}
                  </button>
                  <button type="button" className="btn-secondary !min-h-[40px] px-3 text-[13px]" onClick={() => { setError(null); setEditingRule(r); }}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Editar
                  </button>
                  {confirmDeleteRuleId === r.id ? (
                    <span className="inline-flex flex-wrap items-center gap-2 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-1.5 text-xs">
                      <span className="text-[var(--danger)]">Excluir regra e decisões?</span>
                      <button type="button" className="font-semibold text-[var(--danger)] hover:underline" onClick={() => void deleteRule(r.id)}>Excluir</button>
                      <button type="button" className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmDeleteRuleId(null)}>Cancelar</button>
                    </span>
                  ) : (
                    <button type="button" className="btn-ghost !min-h-[40px] px-3 text-[13px] text-[var(--danger)]" onClick={() => setConfirmDeleteRuleId(r.id)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
                    </button>
                  )}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {editing !== null && (
        <RoutineFormModal
          routine={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={saveRoutine}
        />
      )}
      {editingRule !== null && (
        <RuleFormModal
          rule={editingRule === 'new' ? null : editingRule}
          onClose={() => setEditingRule(null)}
          onSave={saveRule}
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

function RuleFormModal({ rule, onClose, onSave }: {
  rule: RoutineRule | null;
  onClose: () => void;
  onSave: (rule: RoutineRule) => Promise<void>;
}) {
  const [ruleId] = useState(() => rule?.id ?? createId());
  const [title, setTitle] = useState(rule?.title ?? '');
  const [kind, setKind] = useState<RoutineRuleKind>(rule?.kind ?? 'weekday');
  const [startTime, setStartTime] = useState(rule?.startTime ?? '08:00');
  const [endTime, setEndTime] = useState(rule?.endTime ?? '08:30');
  const [activityKind, setActivityKind] = useState<RoutineActivityKind>(rule?.activityKind ?? 'custom');
  const [notes, setNotes] = useState(rule?.notes ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(rule?.weekdays?.length ? rule.weekdays : [1, 2, 3, 4, 5]);
  const [monthDaysText, setMonthDaysText] = useState((rule?.monthDays ?? []).join(', '));
  const [everyDays, setEveryDays] = useState(String(rule?.everyDays ?? 7));
  const [anchorDate, setAnchorDate] = useState(rule?.anchorDate || todayISO());
  const [seasonStart, setSeasonStart] = useState(rule?.seasonStart ?? '12-01');
  const [seasonEnd, setSeasonEnd] = useState(rule?.seasonEnd ?? '02-28');
  const [exceptions, setExceptions] = useState<string[]>(rule?.exceptions ?? []);
  const [newException, setNewException] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleDay = (d: number) => setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  const addException = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newException)) { setErr('Escolha uma data válida para a exceção.'); return; }
    setExceptions((prev) => (prev.includes(newException) ? prev : [...prev, newException].sort()));
    setNewException('');
    setErr(null);
  };

  const submit = async () => {
    const parsedDays = monthDaysText.split(/[^0-9]+/).filter((s) => s.length > 0).map(Number);
    if (kind === 'monthday') {
      if (parsedDays.length === 0) { setErr('Informe pelo menos um dia do mês (ex.: 5, 20).'); return; }
      if (parsedDays.some((d) => !Number.isInteger(d) || d < 1 || d > 31)) { setErr('Os dias do mês precisam estar entre 1 e 31.'); return; }
    }
    const next: RoutineRule = {
      id: ruleId,
      title: title.trim(),
      kind,
      startTime,
      endTime,
      activityKind,
      notes: notes.trim(),
      active: rule?.active ?? true,
      weekdays,
      monthDays: kind === 'monthday' ? Array.from(new Set(parsedDays)).sort((a, b) => a - b) : (rule?.monthDays ?? []),
      everyDays: Number(everyDays),
      anchorDate,
      seasonStart,
      seasonEnd,
      exceptions,
    };
    const validation = validateRoutineRule(next);
    if (validation) { setErr(validation); return; }
    setErr(null);
    setSaving(true);
    try {
      await onSave(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Não foi possível salvar a regra.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={rule ? 'Editar regra' : 'Nova regra adaptativa'}
      description="Escolha quando a regra vale e o horário do bloco. Ela só aparece como sugestão no dia, com a origem visível."
      wide
      dismissible={!saving}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
          <div>
            <label className="label" htmlFor="rule-title">Nome da regra *</label>
            <input id="rule-title" className="input" placeholder="Ex.: Alongar, Revisar finanças, Estudar inglês" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="rule-kind">Quando vale *</label>
            <select id="rule-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as RoutineRuleKind)}>
              {(Object.keys(RULE_KIND_LABEL) as RoutineRuleKind[]).map((k) => <option key={k} value={k}>{RULE_KIND_LABEL[k]}</option>)}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="rule-start">Início *</label>
            <input id="rule-start" type="time" className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="rule-end">Fim *</label>
            <input id="rule-end" type="time" className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="rule-activity-kind">Tipo de atividade</label>
            <select id="rule-activity-kind" className="input" value={activityKind} onChange={(e) => setActivityKind(e.target.value as RoutineActivityKind)}>
              {KIND_OPTIONS.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}
            </select>
          </div>
        </div>

        {kind === 'weekday' && (
          <fieldset>
            <legend className="label">Dias da semana *</legend>
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <button key={d} type="button" aria-pressed={weekdays.includes(d)} onClick={() => toggleDay(d)}
                  className={cn('chip !min-h-[40px]', weekdays.includes(d) && 'chip-active')}>
                  {weekdayShort(d)}
                  <span className="sr-only"> {weekdayLong(d)}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {kind === 'monthday' && (
          <div className="sm:max-w-sm">
            <label className="label" htmlFor="rule-monthdays">Dias do mês *</label>
            <input id="rule-monthdays" className="input" placeholder="Ex.: 5, 20" inputMode="numeric" value={monthDaysText} onChange={(e) => setMonthDaysText(e.target.value)} />
            <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">
              Separe por vírgula (1 a 31). Em meses sem o dia escolhido (ex.: 31 em abril), a regra não dispara naquele mês.
            </p>
          </div>
        )}

        {kind === 'interval' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="rule-every">A cada quantos dias? *</label>
              <input id="rule-every" className="input" inputMode="numeric" value={everyDays} onChange={(e) => setEveryDays(e.target.value)} placeholder="Ex.: 3" />
              <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">Ex.: 3 = vale na data de início e a cada 3 dias depois dela.</p>
            </div>
            <div>
              <label className="label" htmlFor="rule-anchor">Data de início da contagem *</label>
              <input id="rule-anchor" type="date" className="input" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} />
            </div>
          </div>
        )}

        {kind === 'seasonal' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="rule-season-start">Início do período *</label>
              <input id="rule-season-start" type="date" className="input" value={`2000-${seasonStart}`} onChange={(e) => { if (e.target.value) setSeasonStart(e.target.value.slice(5, 10)); }} />
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">Vale de {seasonStart.slice(3, 5)}/{seasonStart.slice(0, 2)}…</p>
            </div>
            <div>
              <label className="label" htmlFor="rule-season-end">Fim do período *</label>
              <input id="rule-season-end" type="date" className="input" value={`2000-${seasonEnd}`} onChange={(e) => { if (e.target.value) setSeasonEnd(e.target.value.slice(5, 10)); }} />
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">…até {seasonEnd.slice(3, 5)}/{seasonEnd.slice(0, 2)} (inclusive, todos os dias). O ano é só referência; pode virar o ano.</p>
            </div>
          </div>
        )}

        <fieldset>
          <legend className="label">Exceções (datas em que a regra não vale)</legend>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-full sm:max-w-[210px]">
              <label className="sr-only" htmlFor="rule-exception">Data da exceção</label>
              <input id="rule-exception" type="date" className="input" value={newException} onChange={(e) => setNewException(e.target.value)} />
            </div>
            <button type="button" className="btn-secondary !min-h-[42px] px-3 text-xs" onClick={addException}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Adicionar exceção
            </button>
          </div>
          {exceptions.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {exceptions.map((d) => (
                <span key={d} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs tabular">
                  {formatDateBR(d)}
                  <button type="button" className="text-[var(--text-muted)] hover:text-[var(--danger)]" aria-label={`Remover exceção ${formatDateBR(d)}`} onClick={() => setExceptions((prev) => prev.filter((x) => x !== d))}>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-xs leading-5 text-[var(--text-muted)]">Opcional. Ex.: feriado ou viagem em uma data específica.</p>
          )}
        </fieldset>

        <div>
          <label className="label" htmlFor="rule-notes">Observação (opcional)</label>
          <input id="rule-notes" className="input" placeholder="Instrução curta para o bloco" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={120} />
        </div>

        {err && <p className="text-sm text-[var(--danger)]" role="alert">{err}</p>}

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
          <button type="button" className="btn-primary" onClick={() => void submit()} disabled={saving}>
            <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : rule ? 'Salvar alterações' : 'Criar regra'}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}
