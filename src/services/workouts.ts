import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { WorkoutWithExercises, WorkoutLog, Exercise } from '@/types';

export interface WorkoutInput { name: string; weekday: number | null; notes: string; }
export interface ExerciseInput { name: string; muscleGroup: string; setsCount: number; reps: string; weight: string; restSeconds: number | null; notes: string; }
export interface WorkoutLogInput { workoutId: string | null; date: string; durationMinutes: number | null; notes: string; }

const mapWorkout = (r: any) => ({
  id: String(r.id), name: String(r.name), weekday: r.weekday == null ? null : Number(r.weekday), notes: String(r.notes ?? ''),
  active: Number(r.active) === 1, createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});
const mapExercise = (r: any): Exercise => ({
  id: String(r.id), workoutId: String(r.workout_id), name: String(r.name), muscleGroup: String(r.muscle_group ?? ''),
  setsCount: Number(r.sets_count ?? 3), reps: String(r.reps ?? ''), weight: String(r.weight ?? ''),
  restSeconds: r.rest_seconds == null ? null : Number(r.rest_seconds), notes: String(r.notes ?? ''),
  sortOrder: Number(r.sort_order ?? 0), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

export async function listWorkouts(): Promise<WorkoutWithExercises[]> {
  const workouts = await db.query<any>('SELECT * FROM workouts ORDER BY weekday IS NULL, weekday ASC, name COLLATE NOCASE ASC');
  const exercises = await db.query<any>('SELECT * FROM exercises ORDER BY sort_order ASC, created_at ASC');
  const byWorkout = new Map<string, Exercise[]>();
  for (const e of exercises.map(mapExercise)) { const arr = byWorkout.get(e.workoutId) ?? []; arr.push(e); byWorkout.set(e.workoutId, arr); }
  return workouts.map((r) => ({ ...mapWorkout(r), exercises: byWorkout.get(String(r.id)) ?? [] }));
}
export async function createWorkout(i: WorkoutInput): Promise<void> {
  const ts = nowIso();
  await db.run('INSERT INTO workouts (id, name, weekday, notes, active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
    [createId(), i.name.trim(), i.weekday, i.notes.trim(), ts, ts]);
}
export async function updateWorkout(id: string, i: WorkoutInput): Promise<void> {
  await db.run('UPDATE workouts SET name = ?, weekday = ?, notes = ?, updated_at = ? WHERE id = ?', [i.name.trim(), i.weekday, i.notes.trim(), nowIso(), id]);
}
export async function deleteWorkout(id: string): Promise<void> { await db.run('DELETE FROM workouts WHERE id = ?', [id]); }
export async function addExercise(workoutId: string, i: ExerciseInput): Promise<void> {
  const ts = nowIso();
  const rows = await db.query<any>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM exercises WHERE workout_id = ?', [workoutId]);
  const order = Number(rows[0]?.m ?? -1) + 1;
  await db.run(
    'INSERT INTO exercises (id, workout_id, name, muscle_group, sets_count, reps, weight, rest_seconds, notes, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [createId(), workoutId, i.name.trim(), i.muscleGroup.trim(), i.setsCount || 3, i.reps.trim(), i.weight.trim(), i.restSeconds, i.notes.trim(), order, ts, ts],
  );
}
export async function updateExercise(id: string, i: ExerciseInput): Promise<void> {
  if (!i.name.trim()) throw new Error('Dê um nome ao exercício.');
  await db.run(
    'UPDATE exercises SET name = ?, muscle_group = ?, sets_count = ?, reps = ?, weight = ?, rest_seconds = ?, notes = ?, updated_at = ? WHERE id = ?',
    [i.name.trim(), i.muscleGroup.trim(), i.setsCount || 3, i.reps.trim(), i.weight.trim(), i.restSeconds, i.notes.trim(), nowIso(), id],
  );
}
export async function deleteExercise(id: string): Promise<void> { await db.run('DELETE FROM exercises WHERE id = ?', [id]); }
export async function listWorkoutLogs(): Promise<WorkoutLog[]> {
  const rows = await db.query<any>('SELECT * FROM workout_logs ORDER BY date DESC, created_at DESC');
  return rows.map((r) => ({
    id: String(r.id), workoutId: r.workout_id ?? null, date: String(r.date), durationMinutes: r.duration_minutes == null ? null : Number(r.duration_minutes),
    notes: String(r.notes ?? ''), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  }));
}
export async function createWorkoutLog(i: WorkoutLogInput): Promise<void> {
  const ts = nowIso();
  await db.run('INSERT INTO workout_logs (id, workout_id, date, duration_minutes, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [createId(), i.workoutId, i.date, i.durationMinutes, i.notes.trim(), ts, ts]);
}
export async function deleteWorkoutLog(id: string): Promise<void> { await db.run('DELETE FROM workout_logs WHERE id = ?', [id]); }
