import { db, type DbOperation } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';
import type { ActiveWorkoutSession, WorkoutSession, WorkoutSessionSet } from '@/types';
import { listWorkouts } from './workouts';

/**
 * Modo de Treino: sessao em andamento (retomavel) com series registradas uma a uma.
 *
 * Regras:
 * - So existe uma sessao ativa por vez (indice unico parcial no banco).
 * - O cronometro e o descanso sao calculados por TIMESTAMP persistido
 *   (`started_at` e `rest_ends_at`), nunca por contador em memoria.
 * - A sessao so vira registro no historico (`workout_logs` + `exercise_logs`)
 *   quando o treino e finalizado; descartar apaga a sessao e as series dela.
 */

/* ------------------------------------------------------------------ */
/* Funcoes puras (testaveis sem banco)                                 */
/* ------------------------------------------------------------------ */

/** Segundos decorridos desde o inicio da sessao (nunca negativo). */
export function computeElapsedSeconds(startedAt: string, nowMs: number = Date.now()): number {
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((nowMs - start) / 1000));
}

/** Segundos restantes de descanso a partir do timestamp de fim (0 se acabou ou nao ha timer). */
export function restRemainingSeconds(restEndsAt: string | null, nowMs: number = Date.now()): number {
  if (!restEndsAt) return 0;
  const end = Date.parse(restEndsAt);
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.ceil((end - nowMs) / 1000));
}

/** Formata segundos como "mm:ss" (ou "h:mm:ss" a partir de 1 hora). */
export function formatElapsed(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Proximo numero de serie (1-based) para o exercicio dentro da sessao. */
export function nextSetIndex(sets: Array<Pick<WorkoutSessionSet, 'exerciseId' | 'setIndex'>>, exerciseId: string): number {
  let max = 0;
  for (const s of sets) {
    if (s.exerciseId === exerciseId && s.setIndex > max) max = s.setIndex;
  }
  return max + 1;
}

export interface SessionSummary {
  totalSets: number;
  workingSets: number;
  warmupSets: number;
  exercises: number;
  /** Soma de carga x repeticoes das series de trabalho com carga registrada (kg). */
  volumeKg: number;
}

export function summarizeSets(sets: WorkoutSessionSet[]): SessionSummary {
  const working = sets.filter((s) => !s.isWarmup);
  const volume = working.reduce(
    (sum, s) => sum + (typeof s.weight === 'number' && s.weight > 0 ? s.weight * s.reps : 0),
    0,
  );
  const names = new Set(working.map((s) => s.exerciseName.trim().toLowerCase()).filter(Boolean));
  return {
    totalSets: sets.length,
    workingSets: working.length,
    warmupSets: sets.length - working.length,
    exercises: names.size,
    volumeKg: Math.round(volume * 100) / 100,
  };
}

export function formatKg(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export interface ExerciseLogDraft {
  exerciseId: string | null;
  exerciseName: string;
  sets: number;
  reps: string;
  weight: number | null;
}

/**
 * Agrupa as series da sessao por exercicio para gerar um registro de progresso
 * (`exercise_logs`) por exercicio ao finalizar o treino. Series de aquecimento
 * ficam de fora; se o exercicio so tiver aquecimento, ele entra mesmo assim.
 */
export function buildExerciseLogDrafts(sets: WorkoutSessionSet[]): ExerciseLogDraft[] {
  const order: string[] = [];
  const groups = new Map<string, WorkoutSessionSet[]>();
  for (const s of sets) {
    const key = s.exerciseName.trim().toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)!.push(s);
  }
  return order.map((key) => {
    const all = groups.get(key)!;
    const working = all.filter((s) => !s.isWarmup);
    const used = working.length > 0 ? working : all;
    const weights = used
      .map((s) => s.weight)
      .filter((w): w is number => typeof w === 'number' && w > 0);
    return {
      exerciseId: all.find((s) => s.exerciseId)?.exerciseId ?? null,
      exerciseName: all[0]!.exerciseName.trim(),
      sets: used.length,
      reps: used.map((s) => String(s.reps)).join(', '),
      weight: weights.length > 0 ? Math.max(...weights) : null,
    };
  });
}

/** Frase-resumo anexada as notas do registro de treino. */
export function buildFinishNote(summary: SessionSummary): string {
  let first = `Modo de Treino: ${summary.workingSets} ${summary.workingSets === 1 ? 'série' : 'séries'}`;
  if (summary.warmupSets > 0) first += ` (+${summary.warmupSets} aquecimento)`;
  const parts = [
    first,
    `${summary.exercises} ${summary.exercises === 1 ? 'exercício' : 'exercícios'}`,
  ];
  if (summary.volumeKg > 0) parts.push(`volume ${formatKg(summary.volumeKg)} kg`);
  return `${parts.join(', ')}.`;
}

/** Converte o texto de carga ("12,5" ou "12.5") em numero; vazio vira null. */
export function parseWeightInput(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0 || value > 1000) {
    throw new Error('Carga inválida. Use um número entre 0 e 1000 kg.');
  }
  return Math.round(value * 100) / 100;
}

/** Converte um campo inteiro opcional/obrigatorio com validacao de faixa. */
export function parseIntegerInput(
  raw: string,
  label: string,
  min: number,
  max: number,
  optional = false,
): number | null {
  const text = raw.trim();
  if (!text) {
    if (optional) return null;
    throw new Error(`Informe ${label}.`);
  }
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Valor inválido para ${label}: use um número inteiro entre ${min} e ${max}.`);
  }
  return value;
}

/* ------------------------------------------------------------------ */
/* Mapeamento                                                          */
/* ------------------------------------------------------------------ */

function mapSession(row: any): WorkoutSession {
  return {
    id: String(row.id),
    workoutId: String(row.workout_id),
    startedAt: String(row.started_at),
    status: row.status === 'finished' || row.status === 'discarded' ? row.status : 'active',
    endedAt: row.ended_at ? String(row.ended_at) : null,
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    restEndsAt: row.rest_ends_at ? String(row.rest_ends_at) : null,
    restNextLabel: String(row.rest_next_label ?? ''),
    workoutLogId: row.workout_log_id ? String(row.workout_log_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapSet(row: any): WorkoutSessionSet {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    exerciseId: row.exercise_id ? String(row.exercise_id) : null,
    exerciseName: String(row.exercise_name ?? ''),
    setIndex: Number(row.set_index ?? 0),
    weight: row.weight == null ? null : Number(row.weight),
    reps: Number(row.reps ?? 0),
    rir: row.rir == null ? null : Number(row.rir),
    isWarmup: Number(row.is_warmup) === 1,
    note: String(row.note ?? ''),
    completedAt: String(row.completed_at ?? ''),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

/* ------------------------------------------------------------------ */
/* Acesso ao banco                                                     */
/* ------------------------------------------------------------------ */

export async function getActiveSession(): Promise<ActiveWorkoutSession | null> {
  const rows = await db.query<any>("SELECT * FROM workout_sessions WHERE status = 'active' ORDER BY created_at DESC LIMIT 1");
  if (rows.length === 0) return null;
  const session = mapSession(rows[0]);
  const setRows = await db.query<any>(
    'SELECT * FROM workout_session_sets WHERE session_id = ? ORDER BY completed_at ASC, set_index ASC',
    [session.id],
  );
  const workouts = await listWorkouts();
  return {
    ...session,
    sets: setRows.map(mapSet),
    workout: workouts.find((w) => w.id === session.workoutId) ?? null,
  };
}

/**
 * Inicia uma sessao para o treino informado. Se ja houver uma sessao ativa do
 * mesmo treino, devolve-a (retomada); se for de outro treino, explica o que fazer.
 */
export async function startSession(workoutId: string): Promise<ActiveWorkoutSession> {
  const workouts = await listWorkouts();
  const workout = workouts.find((w) => w.id === workoutId);
  if (!workout) throw new Error('Treino não encontrado.');
  const active = await getActiveSession();
  if (active) {
    if (active.workoutId === workoutId) return active;
    throw new Error('Já existe um treino em andamento. Finalize ou descarte antes de iniciar outro.');
  }
  if (workout.exercises.length === 0) {
    throw new Error('Adicione pelo menos um exercício antes de iniciar o treino.');
  }
  const id = createId();
  const ts = nowIso();
  try {
    await db.run(
      "INSERT INTO workout_sessions (id, workout_id, started_at, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)",
      [id, workoutId, ts, ts, ts],
    );
  } catch {
    const again = await getActiveSession();
    if (again && again.workoutId === workoutId) return again;
    throw new Error('Já existe um treino em andamento. Finalize ou descarte antes de iniciar outro.');
  }
  const started = await getActiveSession();
  if (!started) throw new Error('Não foi possível iniciar o treino.');
  return started;
}

export interface LogSetInput {
  sessionId: string;
  exerciseId: string;
  exerciseName: string;
  reps: number;
  weight?: number | null;
  rir?: number | null;
  isWarmup?: boolean;
  note?: string;
  /** Texto do proximo passo exibido junto ao descanso (ex.: "Supino — série 2 de 4"). */
  restLabel?: string;
}

/** Registra uma serie na sessao ativa e agenda o descanso pelo timestamp do exercicio. */
export async function logSet(input: LogSetInput): Promise<void> {
  const sessionRows = await db.query<any>(
    "SELECT * FROM workout_sessions WHERE id = ? AND status = 'active' LIMIT 1",
    [input.sessionId],
  );
  if (sessionRows.length === 0) throw new Error('Nenhum treino em andamento para registrar a série.');
  const name = input.exerciseName.trim();
  if (!name) throw new Error('Exercício inválido.');
  if (!Number.isInteger(input.reps) || input.reps < 1 || input.reps > 200) {
    throw new Error('Repetições deve ser um número inteiro entre 1 e 200.');
  }
  if (input.weight !== undefined && input.weight !== null
    && (!Number.isFinite(input.weight) || input.weight < 0 || input.weight > 1000)) {
    throw new Error('Carga inválida. Use um número entre 0 e 1000 kg.');
  }
  if (input.rir !== undefined && input.rir !== null
    && (!Number.isInteger(input.rir) || input.rir < 0 || input.rir > 10)) {
    throw new Error('RIR deve ser um número inteiro entre 0 e 10.');
  }

  const idxRows = await db.query<any>(
    'SELECT COALESCE(MAX(set_index), 0) AS m FROM workout_session_sets WHERE session_id = ? AND exercise_id = ?',
    [input.sessionId, input.exerciseId],
  );
  const setIndex = Number(idxRows[0]?.m ?? 0) + 1;

  const exRows = await db.query<any>('SELECT rest_seconds FROM exercises WHERE id = ? LIMIT 1', [input.exerciseId]);
  const restSeconds = exRows[0]?.rest_seconds == null ? null : Number(exRows[0].rest_seconds);
  const ts = nowIso();
  const restEndsAt = restSeconds && restSeconds > 0
    ? new Date(Date.now() + restSeconds * 1000).toISOString()
    : null;

  const ops: DbOperation[] = [
    {
      sql: `INSERT INTO workout_session_sets
        (id, session_id, exercise_id, exercise_name, set_index, weight, reps, rir, is_warmup, note, completed_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        createId(), input.sessionId, input.exerciseId, name, setIndex,
        input.weight ?? null, input.reps, input.rir ?? null, input.isWarmup ? 1 : 0,
        input.note?.trim() ?? '', ts, ts, ts,
      ],
    },
    {
      sql: 'UPDATE workout_sessions SET rest_ends_at = ?, rest_next_label = ?, updated_at = ? WHERE id = ?',
      params: [restEndsAt, restEndsAt ? (input.restLabel?.trim() ?? '') : '', ts, input.sessionId],
    },
  ];
  await db.batch(ops);
}

/** Remove uma serie registrada por engano (desfazer). */
export async function removeSessionSet(setId: string): Promise<void> {
  await db.run('DELETE FROM workout_session_sets WHERE id = ?', [setId]);
}

/** Encerra o descanso atual sem registrar serie. */
export async function clearRestTimer(sessionId: string): Promise<void> {
  await db.run(
    "UPDATE workout_sessions SET rest_ends_at = NULL, rest_next_label = '', updated_at = ? WHERE id = ? AND status = 'active'",
    [nowIso(), sessionId],
  );
}

export interface FinishSessionResult {
  workoutLogId: string;
  durationSeconds: number;
  durationMinutes: number;
  summary: SessionSummary;
}

/**
 * Finaliza a sessao: cria o registro em `workout_logs`, um `exercise_logs` por
 * exercicio (para a progressao) e marca a sessao como concluida — tudo em um lote.
 */
export async function finishSession(sessionId: string, notes = ''): Promise<FinishSessionResult> {
  const rows = await db.query<any>('SELECT * FROM workout_sessions WHERE id = ? LIMIT 1', [sessionId]);
  if (rows.length === 0) throw new Error('Treino em andamento não encontrado.');
  const session = mapSession(rows[0]);
  if (session.status !== 'active') throw new Error('Este treino já foi encerrado.');

  const setRows = await db.query<any>(
    'SELECT * FROM workout_session_sets WHERE session_id = ? ORDER BY completed_at ASC, exercise_name COLLATE NOCASE ASC, set_index ASC',
    [sessionId],
  );
  const sets = setRows.map(mapSet);
  if (sets.length === 0) {
    throw new Error('Registre ao menos uma série antes de finalizar. Para sair sem registrar, descarte o treino.');
  }

  const now = new Date();
  const ts = now.toISOString();
  const date = todayISO();
  const elapsed = computeElapsedSeconds(session.startedAt, now.getTime());
  const durationMinutes = Math.max(1, Math.round(elapsed / 60));
  const summary = summarizeSets(sets);
  const autoNote = buildFinishNote(summary);
  const userNote = notes.trim().slice(0, 1000);
  const logNotes = userNote ? `${userNote} ${autoNote}` : autoNote;
  const workoutLogId = createId();

  const ops: DbOperation[] = [
    {
      sql: 'INSERT INTO workout_logs (id, workout_id, date, duration_minutes, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      params: [workoutLogId, session.workoutId, date, durationMinutes, logNotes, ts, ts],
    },
  ];
  for (const draft of buildExerciseLogDrafts(sets)) {
    ops.push({
      sql: `INSERT INTO exercise_logs
        (id, workout_id, exercise_id, exercise_name, date, sets, reps, weight, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        createId(), session.workoutId, draft.exerciseId, draft.exerciseName, date,
        draft.sets, draft.reps, draft.weight, '', ts, ts,
      ],
    });
  }
  ops.push({
    sql: `UPDATE workout_sessions
      SET status = 'finished', ended_at = ?, duration_seconds = ?, workout_log_id = ?,
          rest_ends_at = NULL, rest_next_label = '', updated_at = ?
      WHERE id = ?`,
    params: [ts, elapsed, workoutLogId, ts, sessionId],
  });
  await db.batch(ops);

  return { workoutLogId, durationSeconds: elapsed, durationMinutes, summary };
}

/** Descarta a sessao ativa e as series dela (nada vai para o historico). */
export async function discardSession(sessionId: string): Promise<void> {
  await db.run("DELETE FROM workout_sessions WHERE id = ? AND status = 'active'", [sessionId]);
}
