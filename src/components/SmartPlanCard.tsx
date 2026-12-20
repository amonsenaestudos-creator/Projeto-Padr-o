import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, Check, Eraser, ListTree, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { usePlanStore } from '@/stores/planStore';
import { useRoutineStore } from '@/stores/routineStore';
import { useFixedBlockStore } from '@/stores/fixedBlockStore';
import { withFixedBlocks } from '@/services/fixedBlocks';
import { generateSmartPlan } from '@/services/smartPlanner';
import type { PlanKind, PlanSuggestion } from '@/services/smartPlanner';
import { suggestReplan, type ReorgAction } from '@/services/organization';
import { evaluateDayLoad } from '@/services/routineEngine';
import { cn, formatDateBR, todayISO } from '@/utils/date';

const kindMeta: Record<PlanKind, { label: string; badge: string }> = {
  task: { label: 'Tarefa', badge: 'badge-info' },
  assignment: { label: 'Trabalho', badge: 'badge-warn' },
  habit: { label: 'Hábito', badge: 'badge-ok' },
  routine: { label: 'Rotina', badge: 'badge-neutral' },
  custom: { label: 'Pessoal', badge: 'badge-neutral' },
  break: { label: 'Pausa', badge: 'badge-neutral' },
};

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };

export function SmartPlanCard() {
  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const loadEvents = useEventStore((s) => s.loadRange);
  const assignments = useAssignmentStore((s) => s.assignments);
  const loadAssignments = useAssignmentStore((s) => s.load);
  const habits = useHabitStore((s) => s.habits);
  const loadHabits = useHabitStore((s) => s.load);
  const routines = useRoutineStore((s) => s.routines);
  const routineLogs = useRoutineStore((s) => s.logs);
  const routineDate = useRoutineStore((s) => s.date);
  const loadRoutines = useRoutineStore((s) => s.load);
  const values = useSettingsStore((s) => s.values);
  const fixedBlocks = useFixedBlockStore((s) => s.blocks);
  const loadFixedBlocks = useFixedBlockStore((s) => s.load);
  const blocks = usePlanStore((s) => s.blocks);
  const loading = usePlanStore((s) => s.loading);
  const loadPlan = usePlanStore((s) => s.load);
  const save = usePlanStore((s) => s.save);
  const toggle = usePlanStore((s) => s.toggle);
  const remove = usePlanStore((s) => s.remove);
  const clear = usePlanStore((s) => s.clear);

  const [suggestions, setSuggestions] = useState<PlanSuggestion[] | null>(null);
  const [leftover, setLeftover] = useState(0);
  const [loadSummary, setLoadSummary] = useState<{ demandMinutes: number; availableMinutes: number; overflowMinutes: number; leftover: number } | null>(null);
  const [reorg, setReorg] = useState<ReorgAction[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const today = todayISO();

  useEffect(() => {
    void loadPlan(today);
    void loadEvents(today, today);
    void loadAssignments();
    void loadHabits();
    void loadFixedBlocks();
    if (routineDate !== today) void loadRoutines(today);
  }, [today, loadPlan, loadEvents, loadAssignments, loadHabits, loadFixedBlocks, loadRoutines, routineDate]);

  const busyEvents = useMemo(() => withFixedBlocks(events, fixedBlocks, today), [events, fixedBlocks, today]);

  const doneCount = blocks.filter((b) => b.done).length;
  const pct = blocks.length > 0 ? Math.round((doneCount / blocks.length) * 100) : 0;
  const previewVariable = (suggestions ?? []).filter((b) => b.kind !== 'routine');
  const previewMinutes = useMemo(
    () => previewVariable.reduce((sum, b) => sum + Math.max(0, toMin(b.endTime) - toMin(b.startTime)), 0),
    [previewVariable],
  );

  const generate = () => {
    const result = generateSmartPlan({
      today, now: new Date(), dayStart: values.day_start || '06:00', sleepTime: values.sleep_time || '22:30',
      tasks, events: busyEvents, assignments, habits, routines, routineLogs: routineDate === today ? routineLogs : [], maxBlocks: 5,
    });
    setSuggestions(result.blocks);
    setLeftover(result.leftover);
    setLoadSummary({
      demandMinutes: result.demandMinutes, availableMinutes: result.availableMinutes,
      overflowMinutes: result.overflowMinutes, leftover: result.leftover,
    });
    setReorg(null);
    setConfirmClear(false);
  };

  const computeReorg = () => {
    const dayStart = values.day_start || '06:00';
    const sleepTime = values.sleep_time || '22:30';
    const result = suggestReplan({
      today, now: new Date(), tasks, events: busyEvents, fixedBlocks, assignments, habits,
      routines, routineLogs: routineDate === today ? routineLogs : [], dayStart, sleepTime,
    });
    setReorg(result.actions.slice(0, 6));
  };

  const loadSnapshot = useMemo(
    () => evaluateDayLoad({ date: today, routines, routineLogs: routineDate === today ? routineLogs : [], events: busyEvents, dayStart: values.day_start || '06:00', sleepTime: values.sleep_time || '22:30' }),
    [today, routines, routineLogs, routineDate, busyEvents, values.day_start, values.sleep_time],
  );

  const apply = async () => {
    if (!suggestions || suggestions.length === 0) return;
    setBusy(true);
    try {
      await save(today, suggestions.map((b) => ({
        startTime: b.startTime, endTime: b.endTime, title: b.title, kind: b.kind, refId: b.refId, detail: b.detail,
      })));
      setSuggestions(null);
    } finally { setBusy(false); }
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-4 p-5 md:flex-row md:items-start md:justify-between md:p-6">
        <div className="flex items-start gap-4">
          <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[color-mix(in_srgb,var(--accent)_28%,transparent)] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="section-title">Organização automática</p>
              <span className="badge badge-neutral">Motor local · sem IA externa</span>
            </div>
            <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em] md:text-xl">Plano do dia</h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
              Monta um roteiro com seus horários livres, prioridades, rotina e prazos reais. Você revisa antes de salvar — nada é alterado sem sua confirmação.
            </p>
          </div>
        </div>
        {suggestions === null && (
          <button className="btn-primary shrink-0" onClick={generate} disabled={loading}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {blocks.length > 0 ? 'Regerar sugestão' : 'Organizar meu dia'}
          </button>
        )}
      </div>

      {/* Prévia da sugestão */}
      {suggestions !== null && (
        <div className="border-t border-[var(--border)] bg-[var(--bg-subtle)] p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">Prévia da sugestão para hoje</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Nada foi salvo ainda. Revise os blocos e confirme para aplicar.
              </p>
            </div>
            {suggestions.length > 0 && (
              <span className="badge badge-info">{previewVariable.length} {previewVariable.length === 1 ? 'bloco sugerido' : 'blocos sugeridos'} · {previewMinutes} min</span>
            )}
          </div>

          {suggestions.length === 0 ? (
            <div className="empty-state mt-4">
              <p className="text-sm font-medium">Sem espaço livre suficiente ou sem pendências para hoje</p>
              <p className="mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
                Você pode ajustar o início do dia e a hora de dormir nas configurações, ou adicionar uma tarefa com prazo.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Link to="/tarefas" className="btn-secondary">Ver tarefas</Link>
                <button className="btn-ghost" onClick={() => setSuggestions(null)}>Fechar</button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-4 space-y-2">
                {suggestions.map((b, i) => {
                  const km = kindMeta[b.kind];
                  const fixed = b.kind === 'routine';
                  return (
                    <div key={`${b.refId ?? 'x'}-${i}`} className={cn('flex items-start gap-3 rounded-[14px] border p-3.5', fixed ? 'border-[var(--border)] bg-[var(--bg-muted)]' : 'border-[var(--border)] bg-[var(--bg-elev)] shadow-[var(--shadow-xs)]')}>
                      <div className="w-[72px] shrink-0 text-xs font-semibold leading-5 tabular text-[var(--text)]">
                        {b.startTime}
                        <br />
                        <span className="font-normal text-[var(--text-soft)]">até {b.endTime}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium">{b.title}</p>
                          <span className={cn('badge', km.badge)}>{km.label}</span>
                          {fixed && <span className="text-[11px] text-[var(--text-soft)]">horário fixo</span>}
                        </div>
                        {b.detail && <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">{b.detail}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
              {leftover > 0 && (
                <p className="mt-3 text-xs leading-5 text-[var(--text-muted)]">
                  {leftover} {leftover === 1 ? 'item importante ficou' : 'itens importantes ficaram'} fora do plano de hoje. Sem culpa — o essencial já está priorizado, e você pode reagendar o resto.
                </p>
              )}

              {loadSummary && (loadSummary.overflowMinutes > 0 || loadSummary.leftover > 0) && (
                <div className="mt-3">
                  {reorg === null ? (
                    <button type="button" className="btn-secondary !min-h-9 text-xs" onClick={computeReorg}>
                      <ListTree className="h-3.5 w-3.5" aria-hidden="true" /> Ver sugestões de reorganização
                    </button>
                  ) : (
                    <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3.5">
                      <p className="text-xs font-semibold">Sugestões para o que não coube</p>
                      <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">Apenas sugestões: prazos e tarefas continuam como estavam. Ajuste em Tarefas o que fizer sentido.</p>
                      {reorg.length === 0 ? (
                        <p className="mt-2 text-xs text-[var(--text-muted)]">As prioridades de hoje já estão encaixadas no plano.</p>
                      ) : (
                        <ul className="mt-2 space-y-1.5">
                          {reorg.map((action) => (
                            <li key={action.id} className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-elev)] px-2.5 py-2 text-xs leading-5">
                              <span className="font-semibold">
                                {action.kind === 'schedule'
                                  ? `Encaixar hoje às ${action.startTime}`
                                  : action.kind === 'postpone'
                                    ? `Adiar para ${formatDateBR(action.proposedDate ?? today)}`
                                    : 'Deixar na lista para os próximos dias'}
                              </span>
                              {' · '}{action.title}
                              <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">{action.rationale}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn-primary" onClick={() => void apply()} disabled={busy}>
                  {busy ? 'Salvando...' : fixedOnly(suggestions) ? 'Salvar rotina no plano' : 'Usar este plano'}
                </button>
                <button className="btn-ghost" onClick={() => setSuggestions(null)} disabled={busy}>Descartar</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Plano salvo */}
      {suggestions === null && blocks.length > 0 && (
        <div className="border-t border-[var(--border)] p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">{doneCount} de {blocks.length} blocos concluídos</p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">Plano salvo para hoje · {pct}% concluído</p>
            </div>
            {confirmClear ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-1.5 text-xs">
                <span>Limpar todo o plano?</span>
                <button className="font-semibold text-[var(--danger)] hover:underline" onClick={async () => { await clear(today); setConfirmClear(false); }}>Limpar</button>
                <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmClear(false)}>Cancelar</button>
              </span>
            ) : (
              <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmClear(true)}>
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" /> Limpar plano
              </button>
            )}
          </div>
          <div className="progress mt-3"><span style={{ width: `${pct}%` }} /></div>

          <div className="mt-4 space-y-2">
            {blocks.map((b) => {
              const km = kindMeta[b.kind as PlanKind] ?? kindMeta.custom;
              return (
                <div key={b.id} className={cn('flex items-start gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 transition-colors', b.done && 'opacity-70')}>
                  <button
                    className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border-2 transition-all',
                      b.done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-muted)]')}
                    aria-label={b.done ? `Desmarcar ${b.title}` : `Concluir ${b.title}`}
                    aria-pressed={b.done}
                    onClick={() => void toggle(b.id)}
                  >
                    {b.done && <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold tabular text-[var(--text-muted)]">{b.startTime} – {b.endTime}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <p className={cn('text-sm font-medium', b.done && 'text-[var(--text-muted)] line-through')}>{b.title}</p>
                      <span className={cn('badge', km.badge)}>{km.label}</span>
                    </div>
                    {b.detail && <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">{b.detail}</p>}
                  </div>
                  <button className="shrink-0 rounded-lg p-1.5 text-[var(--text-soft)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--danger)]" onClick={() => void remove(b.id)} aria-label={`Remover ${b.title} do plano`} title="Remover do plano">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          {doneCount === blocks.length && blocks.length > 0 && (
            <p className="mt-3 text-sm font-medium text-[var(--ok)]">Plano concluído. O que sobrou do dia é seu.</p>
          )}
        </div>
      )}

      {suggestions === null && blocks.length === 0 && !loading && (
        <div className="border-t border-[var(--border)] px-5 py-4 md:px-6">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-6 text-[var(--text-muted)]">
            <CalendarRange className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Nenhum plano salvo para hoje. A carga atual do dia é <span className="font-semibold text-[var(--text)]">{loadSnapshot.loadPct}%</span>
            {loadSnapshot.conflicts.length > 0 ? ` e há ${loadSnapshot.conflicts.length} conflito(s) de horário.` : '.'} Toque em <span className="font-medium text-[var(--text)]">Organizar meu dia</span> para receber uma sugestão.
          </p>
        </div>
      )}
    </section>
  );
}

function fixedOnly(items: PlanSuggestion[]): boolean {
  return items.length > 0 && items.every((b) => b.kind === 'routine');
}

function minutesLabel(total: number): string {
  const clamped = Math.max(0, Math.round(total));
  if (clamped < 60) return `${clamped} min`;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}
