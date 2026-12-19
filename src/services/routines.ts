import { db, type DbOperation } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { RoutineActivity, RoutineActivityKind, RoutineLog, RoutineWithActivities } from '@/types';
import { findStaleRoutineActivities } from './recurrence';

export interface RoutineActivityInput {
  title: string;
  startTime: string;
  endTime: string;
  kind?: RoutineActivityKind;
  notes?: string;
}

export interface RoutineInput {
  title: string;
  description?: string;
  daysOfWeek: number[];
  color?: string;
  active?: boolean;
  activities: RoutineActivityInput[];
}

const mapActivity = (r: any): RoutineActivity => ({
  id: String(r.id), routineId: String(r.routine_id), title: String(r.title),
  startTime: String(r.start_time).slice(0, 5), endTime: String(r.end_time).slice(0, 5),
  kind: (r.kind ?? 'custom') as RoutineActivityKind, notes: String(r.notes ?? ''),
  sortOrder: Number(r.sort_order ?? 0), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

const mapRoutine = (r: any, activities: RoutineActivity[]): RoutineWithActivities => {
  let days: number[] = [0, 1, 2, 3, 4, 5, 6];
  try {
    const parsed = JSON.parse(String(r.days_of_week ?? '[]'));
    if (Array.isArray(parsed)) {
      const clean = parsed.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      if (clean.length > 0) days = Array.from(new Set(clean)).sort();
    }
  } catch { /* usa todos os dias */ }
  return {
    id: String(r.id), title: String(r.title), description: String(r.description ?? ''),
    daysOfWeek: days, color: String(r.color ?? 'sage'), active: Number(r.active) === 1,
    createdAt: String(r.created_at), updatedAt: String(r.updated_at), activities,
  };
};

const mapLog = (r: any): RoutineLog => ({
  id: String(r.id), routineId: String(r.routine_id), activityId: String(r.activity_id),
  date: String(r.date), status: String(r.status) as RoutineLog['status'],
  movedToTime: r.moved_to_time ?? null, createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

export async function listRoutines(): Promise<RoutineWithActivities[]> {
  const routines = await db.query<any>('SELECT * FROM routines ORDER BY active DESC, title COLLATE NOCASE ASC');
  const activities = await db.query<any>('SELECT * FROM routine_activities ORDER BY start_time ASC, sort_order ASC, created_at ASC');
  const byRoutine = new Map<string, RoutineActivity[]>();
  for (const a of activities.map(mapActivity)) {
    const arr = byRoutine.get(a.routineId) ?? [];
    arr.push(a);
    byRoutine.set(a.routineId, arr);
  }
  return routines.map((r) => mapRoutine(r, byRoutine.get(String(r.id)) ?? []));
}

export async function listRoutineLogsForDate(date: string): Promise<RoutineLog[]> {
  const rows = await db.query<any>('SELECT * FROM routine_logs WHERE date = ?', [date]);
  return rows.map(mapLog);
}

export async function listRoutineLogsRange(from: string, to: string): Promise<RoutineLog[]> {
  const rows = await db.query<any>('SELECT * FROM routine_logs WHERE date BETWEEN ? AND ?', [from, to]);
  return rows.map(mapLog);
}

function activityOps(routineId: string, activities: RoutineActivityInput[], ts: string, startOrder = 0): DbOperation[] {
  return activities.map((a, i) => ({
    sql: `INSERT INTO routine_activities (id, routine_id, title, start_time, end_time, kind, notes, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [createId(), routineId, a.title.trim(), a.startTime.slice(0, 5), a.endTime.slice(0, 5),
      a.kind ?? 'custom', a.notes?.trim() ?? '', startOrder + i, ts, ts],
  }));
}

export function validateRoutine(input: RoutineInput): string | null {
  if (!input.title.trim()) return 'Dê um nome à rotina.';
  if (!input.daysOfWeek || input.daysOfWeek.length === 0) return 'Escolha pelo menos um dia da semana.';
  if (!input.activities || input.activities.length === 0) return 'Adicione pelo menos uma atividade.';
  for (const a of input.activities) {
    if (!a.title.trim()) return 'Toda atividade precisa de um título.';
    if (!/^\d{2}:\d{2}$/.test(a.startTime) || !/^\d{2}:\d{2}$/.test(a.endTime)) return `Informe início e fim válidos em "${a.title}".`;
    if (a.endTime <= a.startTime) return `Em "${a.title}", o término precisa ser depois do início.`;
  }
  return null;
}

export async function createRoutine(input: RoutineInput): Promise<string> {
  const err = validateRoutine(input);
  if (err) throw new Error(err);
  const id = createId();
  const ts = nowIso();
  const ops: DbOperation[] = [{
    sql: `INSERT INTO routines (id, title, description, days_of_week, color, active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, input.title.trim(), input.description?.trim() ?? '', JSON.stringify(Array.from(new Set(input.daysOfWeek)).sort()),
      input.color ?? 'sage', input.active === false ? 0 : 1, ts, ts],
  }, ...activityOps(id, input.activities, ts)];
  await db.batch(ops);
  return id;
}

export async function updateRoutine(id: string, input: RoutineInput): Promise<void> {
  const err = validateRoutine(input);
  if (err) throw new Error(err);
  const ts = nowIso();
  const ops: DbOperation[] = [{
    sql: `UPDATE routines SET title = ?, description = ?, days_of_week = ?, color = ?, active = ?, updated_at = ? WHERE id = ?`,
    params: [input.title.trim(), input.description?.trim() ?? '', JSON.stringify(Array.from(new Set(input.daysOfWeek)).sort()),
      input.color ?? 'sage', input.active === false ? 0 : 1, ts, id],
  }, {
    sql: 'DELETE FROM routine_activities WHERE routine_id = ?',
    params: [id],
  }, ...activityOps(id, input.activities, ts)];
  await db.batch(ops);
}

export async function setRoutineActive(id: string, active: boolean): Promise<void> {
  await db.run('UPDATE routines SET active = ?, updated_at = ? WHERE id = ?', [active ? 1 : 0, nowIso(), id]);
}

export async function deleteRoutine(id: string): Promise<void> {
  await db.run('DELETE FROM routines WHERE id = ?', [id]);
}

export async function setRoutineLog(activity: { id: string; routineId: string }, date: string, status: RoutineLog['status'], movedToTime: string | null = null): Promise<void> {
  const ts = nowIso();
  await db.run(
    `INSERT INTO routine_logs (id, routine_id, activity_id, date, status, moved_to_time, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(activity_id, date) DO UPDATE SET status = excluded.status, moved_to_time = excluded.moved_to_time, updated_at = excluded.updated_at`,
    [createId(), activity.routineId, activity.id, date, status, movedToTime, ts, ts],
  );
}

export async function clearRoutineLog(activityId: string, date: string): Promise<void> {
  await db.run('DELETE FROM routine_logs WHERE activity_id = ? AND date = ?', [activityId, date]);
}

/**
 * Marca como feitas as atividades de rotina de hoje cujo horário já passou há mais
 * que `graceMinutes` e que ainda não têm registro. Não altera dias passados nem rotinas inativas.
 */
export async function autoCompleteStaleRoutines(now: Date = new Date(), graceMinutes: number = 180): Promise<number> {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [routines, logs] = await Promise.all([listRoutines(), listRoutineLogsForDate(today)]);
  const stale = findStaleRoutineActivities(routines, logs.map((l) => l.activityId), now, graceMinutes, today);
  if (stale.length === 0) return 0;
  const ts = nowIso();
  for (const item of stale) {
    await db.run(
      `INSERT OR IGNORE INTO routine_logs (id, routine_id, activity_id, date, status, moved_to_time, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'done', NULL, ?, ?)`,
      [createId(), item.routine.id, item.activityId, item.date, ts, ts],
    );
  }
  return stale.length;
}
