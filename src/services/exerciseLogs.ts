import { db } from '@/database/database';
import { createId, isValidISODate, nowIso, todayISO } from '@/utils/date';
import type { Exercise } from '@/types';

/**
 * Progressão de treino: registra carga/repetições por exercício e em cada dia,
 * para mostrar "última vez" e recorde pessoal (PR) sem inventar metas.
 */

export interface ExerciseLog {
  id: string;
  workoutId: string;
  exerciseId: string | null;
  exerciseName: string;
  date: string;
  sets: number | null;
  reps: string;
  weight: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExerciseLogInput {
  workoutId: string;
  exerciseId?: string | null;
  exerciseName: string;
  date?: string;
  sets?: number | null;
  reps?: string;
  weight?: number | null;
  notes?: string;
}

function mapRow(row: any): ExerciseLog {
  return {
    id: String(row.id),
    workoutId: String(row.workout_id),
    exerciseId: row.exercise_id ? String(row.exercise_id) : null,
    exerciseName: String(row.exercise_name ?? ''),
    date: String(row.date ?? '').slice(0, 10),
    sets: row.sets === null || row.sets === undefined ? null : Number(row.sets),
    reps: String(row.reps ?? ''),
    weight: row.weight === null || row.weight === undefined ? null : Number(row.weight),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

export async function listExerciseLogs(workoutId?: string): Promise<ExerciseLog[]> {
  const rows = workoutId
    ? await db.query<any>('SELECT * FROM exercise_logs WHERE workout_id = ? ORDER BY date DESC, created_at DESC', [workoutId])
    : await db.query<any>('SELECT * FROM exercise_logs ORDER BY date DESC, created_at DESC');
  return rows.map(mapRow);
}

export async function createExerciseLog(input: ExerciseLogInput): Promise<string> {
  const name = input.exerciseName.trim();
  if (!name) throw new Error('Escolha o exercício.');
  const date = input.date ?? todayISO();
  if (!isValidISODate(date)) throw new Error('Data inválida.');
  if (input.weight !== undefined && input.weight !== null && (input.weight < 0 || input.weight > 1000)) {
    throw new Error('Carga inválida.');
  }
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO exercise_logs (id, workout_id, exercise_id, exercise_name, date, sets, reps, weight, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.workoutId, input.exerciseId ?? null, name, date, input.sets ?? null, input.reps?.trim() ?? '', input.weight ?? null, input.notes?.trim() ?? '', ts, ts],
  );
  return id;
}

export async function removeExerciseLog(id: string): Promise<void> {
  await db.run('DELETE FROM exercise_logs WHERE id = ?', [id]);
}

/** Último registro de um exercício (por nome, ignorando maiúsculas/minúsculas). */
export function lastPerformance(logs: ExerciseLog[], exerciseName: string): ExerciseLog | null {
  const target = exerciseName.trim().toLowerCase();
  let best: ExerciseLog | null = null;
  for (const log of logs) {
    if (log.exerciseName.trim().toLowerCase() !== target) continue;
    if (!best || log.date > best.date) best = log;
  }
  return best;
}

/** Recorde pessoal (maior carga registrada), se houver. */
export function personalBest(logs: ExerciseLog[], exerciseName: string): number | null {
  const target = exerciseName.trim().toLowerCase();
  let best: number | null = null;
  for (const log of logs) {
    if (log.exerciseName.trim().toLowerCase() !== target) continue;
    if (typeof log.weight === 'number' && (best === null || log.weight > best)) best = log.weight;
  }
  return best;
}

/** Topo da faixa de repetições ("10-12" → 12; "30-45s" → 45; "8" → 8). */
export function repCeiling(reps: string): number | null {
  const numbers = (reps.match(/\d+/g) ?? []).map(Number).filter((n) => Number.isFinite(n));
  if (numbers.length === 0) return null;
  return Math.max(...numbers);
}

export interface ProgressionSuggestion {
  /** increase = subir carga; maintain = manter carga e buscar reps; record = sem registro ainda. */
  kind: 'increase' | 'maintain' | 'record';
  suggestedWeight: number | null;
  suggestedReps: string | null;
  label: string;
}

/**
 * Sugestão de progressão baseada no último registro e na faixa do exercício.
 * Nunca obriga: só indica o próximo passo possível. A carga sugerida só vale
 * para exibição até a pessoa confirmar a atualização da ficha.
 */
export function suggestProgression(exercise: Pick<Exercise, 'reps'>, last: ExerciseLog | null): ProgressionSuggestion {
  const fallbackReps = exercise.reps?.trim() ? exercise.reps.trim() : null;
  if (!last || last.weight === null) {
    return { kind: 'record', suggestedWeight: null, suggestedReps: fallbackReps, label: 'Sem registro de carga ainda, anote a que usou hoje.' };
  }
  const ceiling = repCeiling(exercise.reps);
  const done = repCeiling(last.reps);
  const load = `${last.weight.toLocaleString('pt-BR')} kg`;
  if (ceiling !== null && done !== null && done >= ceiling) {
    const step = last.weight >= 20 ? 2.5 : 1;
    const next = Math.round((last.weight + step) * 100) / 100;
    return {
      kind: 'increase', suggestedWeight: next, suggestedReps: fallbackReps,
      label: `Topo da faixa atingido (${last.reps} com ${load}). Próximo passo: ${next.toLocaleString('pt-BR')} kg.`,
    };
  }
  return {
    kind: 'maintain', suggestedWeight: last.weight, suggestedReps: ceiling !== null ? String(ceiling) : null,
    label: `Mantém ${load} e tenta chegar a ${ceiling ?? 'mais'} repetições.`,
  };
}

/** Texto curto da sugestão (mesma regra de suggestProgression). */
export function progressionHint(exercise: Pick<Exercise, 'reps'>, last: ExerciseLog | null): string {
  return suggestProgression(exercise, last).label;
}
