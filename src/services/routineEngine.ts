import type {
  AssignmentWithSteps, EventItem, HabitWithLogs, RoutineActivity, RoutineLog, RoutineWithActivities, TaskWithSubtasks,
} from '@/types';
import { isAssignmentDone } from './assignments';
import { isScheduledOn } from './habits';
import { isTaskOverdue, isTaskPending } from './priorities';
import { formatDateBR } from '@/utils/date';

const parseClock = (value: string | null | undefined, fallback: number): number => {
  if (!value) return fallback;
  const parts = value.split(':');
  const h = Number(parts[0] ?? NaN);
  const m = Number(parts[1] ?? NaN);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
};
const clockLabel = (total: number): string => {
  const clamped = Math.max(0, Math.min(24 * 60, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
};
const addDaysISO = (date: string, days: number): string => {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ------------------------------------------------------------------ */
/* Rotina: expansão, conflitos e carga do dia (funções puras, locais)  */
/* ------------------------------------------------------------------ */

export interface RoutineOccurrence {
  key: string;
  date: string;
  routine: RoutineWithActivities;
  activity: RoutineActivity;
  startMin: number;
  endMin: number;
  /** Horário efetivo (considera adiamento registrado em routine_logs). */
  effectiveStartMin: number;
  effectiveEndMin: number;
  log: RoutineLog | null;
}

export interface BusyRange {
  label: string;
  start: number;
  end: number;
  kind: 'routine' | 'event' | 'task' | 'plan';
  refId?: string;
}

export function weekdayOf(date: string): number {
  return new Date(date + 'T00:00:00').getDay();
}

export function occursOn(routine: RoutineWithActivities, date: string): boolean {
  if (!routine.active) return false;
  if (!routine.daysOfWeek || routine.daysOfWeek.length === 0) return true;
  return routine.daysOfWeek.includes(weekdayOf(date));
}

export function expandRoutineDay(
  routines: RoutineWithActivities[],
  date: string,
  logs: RoutineLog[] = [],
): RoutineOccurrence[] {
  const logByActivity = new Map(logs.filter((l) => l.date === date).map((l) => [l.activityId, l]));
  const result: RoutineOccurrence[] = [];
  for (const routine of routines) {
    if (!occursOn(routine, date)) continue;
    for (const activity of routine.activities) {
      const startMin = parseClock(activity.startTime, 0);
      const endMin = Math.max(startMin + 5, parseClock(activity.endTime, startMin + 30));
      const log = logByActivity.get(activity.id) ?? null;
      const shift = log?.status === 'postponed' && log.movedToTime ? Math.max(0, parseClock(log.movedToTime, startMin) - startMin) : 0;
      result.push({
        key: `${activity.id}:${date}`, date, routine, activity, startMin, endMin,
        effectiveStartMin: startMin + shift, effectiveEndMin: endMin + shift, log,
      });
    }
  }
  return result.sort((a, b) => a.effectiveStartMin - b.effectiveStartMin || a.activity.title.localeCompare(b.activity.title));
}

/** Expande rotinas para um intervalo de datas (sem logs; visão de planejamento). */
export function expandRoutineRange(
  routines: RoutineWithActivities[],
  from: string,
  to: string,
  logs: RoutineLog[] = [],
): RoutineOccurrence[] {
  const dates: string[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 400) {
    dates.push(cursor);
    cursor = addDaysISO(cursor, 1);
    guard++;
  }
  const logsByDate = new Map<string, RoutineLog[]>();
  for (const l of logs) {
    if (l.date < from || l.date > to) continue;
    const arr = logsByDate.get(l.date) ?? [];
    arr.push(l);
    logsByDate.set(l.date, arr);
  }
  return dates.flatMap((d) => expandRoutineDay(routines, d, logsByDate.get(d) ?? []));
}

/** Faixas ocupadas por eventos com horário (duração padrão de 60 min quando não há fim). */
export function busyEventRanges(events: EventItem[], date: string): BusyRange[] {
  const ranges: BusyRange[] = [];
  for (const ev of events) {
    if (ev.startDate !== date || !ev.startTime) continue;
    if (ev.endDate && ev.endDate !== date) continue;
    const start = parseClock(ev.startTime, -1);
    if (start < 0) continue;
    const end = ev.endTime ? Math.max(start + 15, parseClock(ev.endTime, start + 60)) : start + 60;
    ranges.push({ label: ev.title, start, end, kind: 'event', refId: ev.id });
  }
  return ranges.sort((a, b) => a.start - b.start);
}

export interface Conflict {
  a: BusyRange;
  b: BusyRange;
  overlapStart: number;
  overlapEnd: number;
}

/** Detecta sobreposições entre faixas ocupadas (rotina x evento, rotina x rotina, evento x evento). */
export function findConflicts(ranges: BusyRange[]): Conflict[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const conflicts: Conflict[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]!;
      const b = sorted[j]!;
      if (b.start >= a.end) break;
      const overlapStart = Math.max(a.start, b.start);
      const overlapEnd = Math.min(a.end, b.end);
      if (overlapEnd > overlapStart) conflicts.push({ a, b, overlapStart, overlapEnd });
    }
  }
  return conflicts;
}

export function unionMinutes(ranges: Array<{ start: number; end: number }>): number {
  const sorted = ranges.filter((r) => r.end > r.start).sort((a, b) => a.start - b.start);
  let total = 0;
  let curStart: number | null = null;
  let curEnd = 0;
  for (const r of sorted) {
    if (curStart === null) { curStart = r.start; curEnd = r.end; continue; }
    if (r.start <= curEnd) curEnd = Math.max(curEnd, r.end);
    else { total += curEnd - curStart; curStart = r.start; curEnd = r.end; }
  }
  if (curStart !== null) total += curEnd - curStart;
  return total;
}

export interface DayLoad {
  plannedMinutes: number;
  routineMinutes: number;
  eventMinutes: number;
  availableMinutes: number;
  /** Percentual de ocupação (pode passar de 100). */
  loadPct: number;
  level: 'free' | 'balanced' | 'busy' | 'overloaded';
  conflicts: Conflict[];
  occurrences: RoutineOccurrence[];
  eventRanges: BusyRange[];
}

export function evaluateDayLoad(input: {
  date: string;
  routines: RoutineWithActivities[];
  routineLogs?: RoutineLog[];
  events: EventItem[];
  dayStart: string;
  sleepTime: string;
}): DayLoad {
  const { date, routines, routineLogs = [], events, dayStart, sleepTime } = input;
  const windowStart = parseClock(dayStart, 6 * 60);
  const windowEnd = Math.max(windowStart + 60, parseClock(sleepTime, 22 * 60 + 30));
  const availableMinutes = windowEnd - windowStart;
  const occurrences = expandRoutineDay(routines, date, routineLogs).filter((o) => o.log?.status !== 'skipped');
  const routineRanges: BusyRange[] = occurrences
    .map((o) => ({ label: o.activity.title, start: Math.max(windowStart, o.effectiveStartMin), end: Math.min(windowEnd, o.effectiveEndMin), kind: 'routine' as const, refId: o.activity.id }))
    .filter((r) => r.end > r.start);
  const eventRanges = busyEventRanges(events, date)
    .map((r) => ({ ...r, start: Math.max(windowStart, r.start), end: Math.min(windowEnd, r.end) }))
    .filter((r) => r.end > r.start);
  const routineMinutes = unionMinutes(routineRanges);
  const eventMinutes = unionMinutes(eventRanges);
  const plannedMinutes = unionMinutes([...routineRanges, ...eventRanges]);
  const loadPct = availableMinutes > 0 ? Math.round((plannedMinutes / availableMinutes) * 100) : 0;
  const level: DayLoad['level'] = loadPct >= 100 ? 'overloaded' : loadPct >= 85 ? 'busy' : loadPct >= 45 ? 'balanced' : 'free';
  return {
    plannedMinutes, routineMinutes, eventMinutes, availableMinutes, loadPct, level,
    conflicts: findConflicts([...routineRanges, ...eventRanges]), occurrences, eventRanges,
  };
}

/* ------------------------------------------------------------------ */
/* Hábitos negligenciados                                              */
/* ------------------------------------------------------------------ */

export function habitCompletionInWindow(habit: HabitWithLogs, from: string, to: string): { scheduled: number; done: number; pct: number | null } {
  const doneSet = new Set(habit.logs.filter((l) => l.completed).map((l) => l.date));
  let scheduled = 0;
  let done = 0;
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 400) {
    if (habit.frequency === 'daily' || !habit.weekdays || habit.weekdays.length === 0 || isScheduledOn(habit, cursor)) {
      scheduled++;
      if (doneSet.has(cursor)) done++;
    }
    cursor = addDaysISO(cursor, 1);
    guard++;
  }
  return { scheduled, done, pct: scheduled === 0 ? null : Math.round((done / scheduled) * 100) };
}

export function daysBetween(from: string, to: string): number {
  const a = new Date(from + 'T00:00:00').getTime();
  const b = new Date(to + 'T00:00:00').getTime();
  return Math.round((b - a) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* Central de atenção: problemas reais, ordenados por severidade       */
/* ------------------------------------------------------------------ */

export type AttentionKind = 'conflict' | 'overload' | 'overdue' | 'deadline' | 'assignment' | 'habit' | 'forgotten' | 'routine_missed' | 'unscheduled';
export type AttentionSeverity = 'high' | 'medium' | 'low';

export interface AttentionItem {
  id: string;
  severity: AttentionSeverity;
  kind: AttentionKind;
  title: string;
  detail: string;
  to: string;
  actionLabel: string;
  meta?: string;
}

export interface AttentionInput {
  today: string;
  now?: Date;
  tasks: TaskWithSubtasks[];
  assignments: AssignmentWithSteps[];
  events: EventItem[];
  habits: HabitWithLogs[];
  routines: RoutineWithActivities[];
  routineLogs?: RoutineLog[];
  dayStart: string;
  sleepTime: string;
}

export function buildAttentionItems(input: AttentionInput): AttentionItem[] {
  const { today, tasks, assignments, events, habits, routines, routineLogs = [], dayStart, sleepTime } = input;
  const items: AttentionItem[] = [];
  const day = evaluateDayLoad({ date: today, routines, routineLogs, events, dayStart, sleepTime });
  const nowMin = input.now ? input.now.getHours() * 60 + input.now.getMinutes() : null;

  // 1) Conflitos de horário reais
  for (const c of day.conflicts.slice(0, 3)) {
    items.push({
      id: `conflict:${c.a.kind}:${c.a.refId ?? c.a.label}:${c.b.kind}:${c.b.refId ?? c.b.label}`,
      severity: 'high', kind: 'conflict',
      title: `Conflito de horário: ${c.a.label} × ${c.b.label}`,
      detail: `Ambos ocupam ${clockLabel(c.overlapStart)}–${clockLabel(c.overlapEnd)} hoje. Ajuste um dos horários na rotina ou na agenda.`,
      to: c.a.kind === 'routine' ? '/planejamento' : '/agenda', actionLabel: 'Revisar horários', meta: 'Hoje',
    });
  }

  // 2) Dia sobrecarregado
  if (day.level === 'overloaded') {
    items.push({
      id: 'overload', severity: 'high', kind: 'overload',
      title: 'Seu dia está sobrecarregado',
      detail: `${Math.round((day.plannedMinutes / 60) * 10) / 10}h planejadas para ${Math.round((day.availableMinutes / 60) * 10) / 10}h disponíveis (${day.loadPct}%). Considere adiar algo não essencial.`,
      to: '/planejamento', actionLabel: 'Ver planejamento', meta: `${day.loadPct}% ocupado`,
    });
  } else if (day.level === 'busy') {
    items.push({
      id: 'busy', severity: 'medium', kind: 'overload',
      title: 'Dia bem cheio',
      detail: `${Math.round((day.plannedMinutes / 60) * 10) / 10}h de ${Math.round((day.availableMinutes / 60) * 10) / 10}h disponíveis (${day.loadPct}%). Pouco espaço livre — proteja pausas.`,
      to: '/planejamento', actionLabel: 'Ver planejamento', meta: `${day.loadPct}% ocupado`,
    });
  }

  // 3) Tarefas atrasadas (reais, nunca escondidas)
  const pending = tasks.filter(isTaskPending);
  const overdue = pending.filter((t) => isTaskOverdue(t, today)).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  for (const t of overdue.slice(0, 3)) {
    const late = Math.max(1, daysBetween(t.dueDate ?? today, today));
    items.push({
      id: `overdue:${t.id}`, severity: 'high', kind: 'overdue', title: t.title,
      detail: `Atrasada há ${late} ${late === 1 ? 'dia' : 'dias'} (prazo ${formatDateBR(t.dueDate ?? today)}). Reagende ou conclua quando puder.`,
      to: '/tarefas', actionLabel: 'Resolver', meta: 'Atrasada',
    });
  }
  if (overdue.length > 3) {
    items.push({
      id: 'overdue:more', severity: 'high', kind: 'overdue', title: `+${overdue.length - 3} tarefas atrasadas`,
      detail: 'As três mais antigas estão listadas acima. Use o filtro "Atrasadas" em Tarefas para ver todas.',
      to: '/tarefas', actionLabel: 'Ver atrasadas', meta: `${overdue.length} no total`,
    });
  }

  // 4) Trabalhos atrasados / próximos do prazo
  const openAssignments = assignments.filter((a) => !isAssignmentDone(a) && a.dueDate);
  for (const a of openAssignments) {
    const due = a.dueDate as string;
    const diff = daysBetween(today, due);
    if (diff < 0) {
      items.push({
        id: `assignment:${a.id}`, severity: 'high', kind: 'assignment', title: `Trabalho atrasado: ${a.title}`,
        detail: `O prazo era ${formatDateBR(due)} (${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'dia' : 'dias'} atrás). Veja a próxima etapa pendente.`,
        to: '/trabalhos', actionLabel: 'Abrir trabalho', meta: 'Atrasado',
      });
    } else if (diff <= 3) {
      items.push({
        id: `assignment:${a.id}`, severity: diff <= 1 ? 'high' : 'medium', kind: 'assignment', title: `Entrega próxima: ${a.title}`,
        detail: diff === 0 ? 'A entrega é hoje.' : `Faltam ${diff} ${diff === 1 ? 'dia' : 'dias'} (${formatDateBR(due)}).`,
        to: '/trabalhos', actionLabel: 'Abrir trabalho', meta: diff === 0 ? 'Hoje' : `${diff}d`,
      });
    }
  }

  // 5) Tarefas importantes para hoje/urgentes
  const dueTodayImportant = pending.filter((t) =>
    t.dueDate === today && !isTaskOverdue(t, today) && (t.priority === 'urgent' || t.priority === 'high'),
  );
  for (const t of dueTodayImportant.slice(0, 2)) {
    items.push({
      id: `today:${t.id}`, severity: 'medium', kind: 'deadline', title: t.title,
      detail: `Para hoje${t.dueTime ? ` às ${t.dueTime.slice(0, 5)}` : ''} • prioridade ${t.priority === 'urgent' ? 'urgente' : 'alta'}.`,
      to: '/tarefas', actionLabel: 'Abrir', meta: 'Hoje',
    });
  }

  // 6) Tarefas esquecidas (sem prazo, criadas há mais de 7 dias)
  const forgotten = pending.filter((t) => !t.dueDate && t.createdAt && daysBetween(t.createdAt.slice(0, 10), today) > 7);
  if (forgotten.length > 0) {
    const oldest = forgotten.sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]!;
    items.push({
      id: 'forgotten', severity: 'medium', kind: 'forgotten',
      title: `${forgotten.length} ${forgotten.length === 1 ? 'tarefa sem prazo' : 'tarefas sem prazo'} há mais de uma semana`,
      detail: `A mais antiga é "${oldest.title}". Dar um prazo ou descartar ajuda a manter a lista confiável.`,
      to: '/tarefas', actionLabel: 'Revisar', meta: 'Sem prazo',
    });
  }

  // 7) Hábitos negligenciados (agendados e com baixa adesão nos últimos 7 dias)
  const weekStart = addDaysISO(today, -6);
  for (const h of habits) {
    if (!h.active) continue;
    const stats = habitCompletionInWindow(h, weekStart, today);
    if (stats.scheduled >= 2 && stats.pct !== null && stats.pct < 50 && stats.done < stats.scheduled) {
      const doneToday = h.logs.some((l) => l.date === today && l.completed);
      items.push({
        id: `habit:${h.id}`, severity: stats.pct === 0 ? 'medium' : 'low', kind: 'habit',
        title: `Hábito pedindo atenção: ${h.name}`,
        detail: `${stats.done} de ${stats.scheduled} vezes nos últimos 7 dias (${stats.pct}%).${doneToday ? ' Já marcado hoje.' : ' Se ainda fizer sentido hoje, marque em um toque.'}`,
        to: '/habitos', actionLabel: doneToday ? 'Ver hábito' : 'Marcar hábito', meta: `${stats.pct}% em 7d`,
      });
    }
  }

  // 8) Atividades da rotina de hoje cujo horário já passou e não foram registradas
  if (nowMin !== null) {
    const missed = day.occurrences.filter((o) => o.effectiveEndMin <= nowMin && !o.log && o.effectiveStartMin >= parseClock(dayStart, 0));
    for (const o of missed.slice(0, 1)) {
      items.push({
        id: `routine:${o.activity.id}`, severity: 'low', kind: 'routine_missed',
        title: `Rotina de hoje: ${o.activity.title}`,
        detail: `Estava planejada para ${clockLabel(o.effectiveStartMin)}–${clockLabel(o.effectiveEndMin)} e ainda não foi marcada. Marque como feita, adiada ou ignorada.`,
        to: '/planejamento', actionLabel: 'Registrar', meta: clockLabel(o.effectiveStartMin),
      });
    }
  }

  const order: Record<AttentionSeverity, number> = { high: 0, medium: 1, low: 2 };
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => order[a.item.severity] - order[b.item.severity] || a.idx - b.idx)
    .map(({ item }) => item);
}
