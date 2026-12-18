import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { Habit, HabitLog, HabitWithLogs } from '@/types';

export interface HabitInput {
  name: string; category: string; time: string | null; weekdays: number[] | null;
  frequency: Habit['frequency']; targetCount: number; reminderEnabled: boolean;
}

const mapHabit = (r: any): Habit => ({
  id: String(r.id), name: String(r.name), category: String(r.category ?? 'personal'), time: r.time ?? null,
  weekdays: r.weekdays ? JSON.parse(String(r.weekdays)) : null, frequency: (r.frequency ?? 'daily') as Habit['frequency'],
  targetCount: Number(r.target_count ?? 1), reminderEnabled: Number(r.reminder_enabled) === 1, active: Number(r.active) === 1,
  createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});
const mapLog = (r: any): HabitLog => ({
  id: String(r.id), habitId: String(r.habit_id), date: String(r.date), completed: Number(r.completed) === 1,
  notes: String(r.notes ?? ''), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

export async function listHabits(): Promise<HabitWithLogs[]> {
  const habits = await db.query<any>('SELECT * FROM habits ORDER BY active DESC, time IS NULL, time ASC, name COLLATE NOCASE ASC');
  const logs = await db.query<any>('SELECT * FROM habit_logs ORDER BY date DESC');
  const byHabit = new Map<string, HabitLog[]>();
  for (const l of logs.map(mapLog)) { const arr = byHabit.get(l.habitId) ?? []; arr.push(l); byHabit.set(l.habitId, arr); }
  return habits.map((r) => { const h = mapHabit(r); return { ...h, logs: byHabit.get(h.id) ?? [] }; });
}

export async function createHabit(i: HabitInput): Promise<void> {
  const ts = nowIso();
  await db.run(
    `INSERT INTO habits (id, name, category, time, weekdays, frequency, target_count, reminder_enabled, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    [createId(), i.name.trim(), i.category, i.time || null, i.weekdays ? JSON.stringify(i.weekdays) : null, i.frequency,
     Math.max(1, i.targetCount || 1), i.reminderEnabled ? 1 : 0, ts, ts],
  );
}

export async function updateHabit(id: string, i: HabitInput): Promise<void> {
  await db.run(
    `UPDATE habits SET name = ?, category = ?, time = ?, weekdays = ?, frequency = ?, target_count = ?, reminder_enabled = ?, updated_at = ? WHERE id = ?`,
    [i.name.trim(), i.category, i.time || null, i.weekdays ? JSON.stringify(i.weekdays) : null, i.frequency,
     Math.max(1, i.targetCount || 1), i.reminderEnabled ? 1 : 0, nowIso(), id],
  );
}

export async function deleteHabit(id: string): Promise<void> {
  await db.run('DELETE FROM habits WHERE id = ?', [id]);
}

export async function toggleHabitDay(habitId: string, date: string): Promise<void> {
  const rows = await db.query<any>('SELECT id, completed FROM habit_logs WHERE habit_id = ? AND date = ? LIMIT 1', [habitId, date]);
  const ts = nowIso();
  if (rows[0]) {
    await db.run('UPDATE habit_logs SET completed = ?, updated_at = ? WHERE id = ?', [Number(rows[0].completed) === 1 ? 0 : 1, ts, String(rows[0].id)]);
  } else {
    await db.run('INSERT INTO habit_logs (id, habit_id, date, completed, notes, created_at, updated_at) VALUES (?, ?, ?, 1, \'\', ?, ?)',
      [createId(), habitId, date, ts, ts]);
  }
}

export function isScheduledOn(habit: Habit, date: string): boolean {
  if (habit.frequency === 'daily' || !habit.weekdays || habit.weekdays.length === 0) return true;
  return habit.weekdays.includes(new Date(date + 'T00:00:00').getDay());
}

export function consistency(habit: HabitWithLogs, days = 30, from = new Date()): number | null {
  let scheduled = 0, done = 0;
  const doneSet = new Set(habit.logs.filter((l) => l.completed).map((l) => l.date));
  for (let i = 0; i < days; i++) {
    const d = new Date(from); d.setDate(d.getDate() - i);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (isScheduledOn(habit, ds)) { scheduled++; if (doneSet.has(ds)) done++; }
  }
  return scheduled === 0 ? null : Math.round((done / scheduled) * 100);
}
