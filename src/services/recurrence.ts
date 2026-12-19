import type { RoutineWithActivities, Task, TaskWithSubtasks } from '@/types';
import { occursOn } from './routineEngine';

/* ------------------------------------------------------------------ */
/* Recorrência de tarefas e conclusão automática (regras determinísticas) */
/* ------------------------------------------------------------------ */

export const DEFAULT_AUTO_DONE_MINUTES = 180;

/** Converte repeat_days (JSON em texto ou lista) em dias da semana 0..6. */
export function parseRepeatDays(raw: unknown): number[] {
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try { value = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  const days = value.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

export const REPEAT_RULE_LABEL: Record<Task['repeatRule'], string> = {
  none: 'Não repete',
  daily: 'Todos os dias',
  weekdays: 'Dias úteis (seg–sex)',
  weekly: 'Toda semana',
  monthly: 'Todo mês',
  custom: 'Dias escolhidos',
};

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function formatRepeat(task: Pick<Task, 'repeatRule' | 'repeatDays'>): string {
  if (task.repeatRule === 'none') return '';
  if (task.repeatRule === 'weekly' || task.repeatRule === 'custom') {
    const days = parseRepeatDays(task.repeatDays);
    if (days.length > 0) return days.map((d) => WEEKDAY_SHORT[d]).join(', ');
  }
  return REPEAT_RULE_LABEL[task.repeatRule];
}

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fromISO(date: string): Date {
  return new Date(`${date}T00:00:00`);
}

export function addDaysISO(date: string, days: number): string {
  const d = fromISO(date);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

function weekdayOf(date: string): number {
  return fromISO(date).getDay();
}

function addMonthsClamped(date: string, months: number): string {
  const d = fromISO(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toISO(d);
}

/**
 * Próxima data de uma tarefa recorrente, estritamente depois de `fromDate`.
 * Regras:
 * - daily: +1 dia
 * - weekdays: próximo dia útil (seg–sex)
 * - weekly: próximo dia da lista repeatDays (ou +7 dias se vazia)
 * - custom: próximo dia da lista repeatDays (ou +1 dia se vazia)
 * - monthly: mesmo dia do mês seguinte (ajustado ao último dia do mês)
 * - none: null
 */
export function nextOccurrenceDate(
  task: Pick<Task, 'repeatRule' | 'repeatDays'>,
  fromDate: string,
): string | null {
  const rule = task.repeatRule;
  if (!rule || rule === 'none') return null;
  const base = fromDate;
  if (rule === 'daily') return addDaysISO(base, 1);
  if (rule === 'monthly') return addMonthsClamped(base, 1);
  if (rule === 'weekdays') {
    let next = addDaysISO(base, 1);
    for (let i = 0; i < 7 && (weekdayOf(next) === 0 || weekdayOf(next) === 6); i++) next = addDaysISO(next, 1);
    return next;
  }
  const days = parseRepeatDays(task.repeatDays);
  if (days.length === 0) return addDaysISO(base, rule === 'weekly' ? 7 : 1);
  let next = addDaysISO(base, 1);
  for (let i = 0; i < 8; i++) {
    if (days.includes(weekdayOf(next))) return next;
    next = addDaysISO(next, 1);
  }
  return addDaysISO(base, 7);
}

/** Próxima data estritamente após `referenceDate` (ex.: hoje), percorrendo a recorrência. */
export function nextOccurrenceAfter(
  task: Pick<Task, 'repeatRule' | 'repeatDays'>,
  fromDate: string,
  referenceDate: string,
): string | null {
  let next = nextOccurrenceDate(task, fromDate);
  if (!next) return null;
  let guard = 0;
  while (next <= referenceDate && guard < 800) {
    const following = nextOccurrenceDate(task, next);
    if (!following || following <= next) break;
    next = following;
    guard++;
  }
  return next;
}

/** Momento limite (ms) em que a ocorrência deveria ter terminado. Sem hora, vale o fim do dia. */
export function scheduledEndMs(dueDate: string, dueTime: string | null): number {
  if (dueTime && /^\d{1,2}:\d{2}/.test(dueTime)) {
    const [h = NaN, m = NaN] = dueTime.slice(0, 5).split(':').map(Number);
    return new Date(`${dueDate}T00:00:00`).getTime() + (h * 60 + m) * 60_000;
  }
  return new Date(`${dueDate}T23:59:59`).getTime();
}

export interface StaleRecurringTask {
  task: TaskWithSubtasks;
  nextDue: string;
}

/**
 * Identifica tarefas recorrentes pendentes cujo horário já passou há mais que `graceMinutes`.
 * Tarefas não recorrentes nunca entram aqui (não são concluídas sozinhas).
 */
export function findStaleRecurringTasks(
  tasks: TaskWithSubtasks[],
  now: Date,
  graceMinutes: number = DEFAULT_AUTO_DONE_MINUTES,
  today: string = toISO(now),
): StaleRecurringTask[] {
  const grace = Math.max(0, graceMinutes);
  const result: StaleRecurringTask[] = [];
  for (const task of tasks) {
    if (!task.repeatRule || task.repeatRule === 'none') continue;
    if (!task.dueDate) continue;
    if (task.status === 'completed' || task.status === 'cancelled') continue;
    const end = scheduledEndMs(task.dueDate, task.dueTime);
    if (now.getTime() - end <= grace * 60_000) continue;
    const nextDue = nextOccurrenceAfter(task, task.dueDate, today);
    if (!nextDue) continue;
    result.push({ task, nextDue });
  }
  return result;
}

export interface StaleRoutineActivity {
  routine: RoutineWithActivities;
  activityId: string;
  title: string;
  date: string;
  endTime: string;
}

/**
 * Atividades de rotina de hoje (recorrentes por dia da semana) cujo fim já passou
 * há mais que `graceMinutes` e que ainda não têm registro no dia.
 */
export function findStaleRoutineActivities(
  routines: RoutineWithActivities[],
  loggedActivityIds: string[],
  now: Date,
  graceMinutes: number = DEFAULT_AUTO_DONE_MINUTES,
  today: string = toISO(now),
): StaleRoutineActivity[] {
  const grace = Math.max(0, graceMinutes);
  const logged = new Set(loggedActivityIds);
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const result: StaleRoutineActivity[] = [];
  for (const routine of routines) {
    if (!occursOn(routine, today)) continue;
    for (const activity of routine.activities) {
      if (logged.has(activity.id)) continue;
      const [h = NaN, m = NaN] = activity.endTime.slice(0, 5).split(':').map(Number);
      if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
      const endMin = h * 60 + m;
      if (nowMinutes - endMin > grace) {
        result.push({ routine, activityId: activity.id, title: activity.title, date: today, endTime: activity.endTime.slice(0, 5) });
      }
    }
  }
  return result;
}
