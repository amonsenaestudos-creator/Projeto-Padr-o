import { db } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';
import type { Subtask, Task, TaskWithSubtasks, TaskStatus } from '@/types';
import { logActivity } from './history';
import { findRecentDeletion, recordRecentDeletion, removeRecentDeletion } from './recentDeletions';
import { findStaleRecurringTasks, nextOccurrenceAfter, nextOccurrenceDate } from './recurrence';

export interface TaskInput {
  title: string;
  description?: string;
  dueDate?: string | null;
  dueTime?: string | null;
  priority?: Task['priority'];
  category?: Task['category'];
  status?: Task['status'];
  repeatRule?: Task['repeatRule'];
  repeatDays?: string[] | null;
  reminderMinutes?: number | null;
  estimatedMinutes?: number | null;
  projectId?: string | null;
  preferredTime?: string | null;
  availableDays?: number[] | null;
  flexibility?: 'fixed' | 'flexible';
}

function parseAvailableDays(raw: unknown): number[] | null {
  if (Array.isArray(raw)) {
    const days = raw.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    return days.length ? days : null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const days = parsed.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
        return days.length ? days : null;
      }
    } catch { /* ignora */ }
  }
  return null;
}

function mapTask(row: any): Task {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description ?? ''),
    dueDate: row.due_date ?? null,
    dueTime: row.due_time ?? null,
    priority: (row.priority ?? 'medium') as Task['priority'],
    category: (row.category ?? 'personal') as Task['category'],
    status: (row.status ?? 'pending') as Task['status'],
    repeatRule: (row.repeat_rule ?? 'none') as Task['repeatRule'],
    repeatDays: row.repeat_days ?? null,
    reminderMinutes: row.reminder_minutes == null ? null : Number(row.reminder_minutes),
    estimatedMinutes: row.estimated_minutes == null ? null : Number(row.estimated_minutes),
    projectId: row.project_id ? String(row.project_id) : null,
    preferredTime: row.preferred_time ? String(row.preferred_time).slice(0, 5) : null,
    availableDays: parseAvailableDays(row.available_days),
    flexibility: row.flexibility === 'fixed' ? 'fixed' : 'flexible',
    originalDueDate: row.original_due_date ?? null,
    postponeCount: Number(row.postpone_count ?? 0),
    completedAt: row.completed_at ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapSubtask(row: any): Subtask {
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    title: String(row.title),
    completed: Number(row.completed) === 1,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listTasks(): Promise<TaskWithSubtasks[]> {
  const rows = await db.query<any>(
    `SELECT * FROM tasks ORDER BY
      CASE status WHEN 'pending' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'postponed' THEN 2 WHEN 'completed' THEN 3 ELSE 4 END,
      CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
      due_date ASC,
      CASE WHEN due_time IS NULL THEN 1 ELSE 0 END,
      due_time ASC,
      CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
      created_at DESC`
  );
  const subtasks = await db.query<any>('SELECT * FROM subtasks ORDER BY sort_order ASC, created_at ASC');
  const byTask = new Map<string, Subtask[]>();
  for (const s of subtasks.map(mapSubtask)) {
    const arr = byTask.get(s.taskId) ?? [];
    arr.push(s);
    byTask.set(s.taskId, arr);
  }
  return rows.map((r) => ({ ...mapTask(r), subtasks: byTask.get(String(r.id)) ?? [] }));
}

export async function getTask(id: string): Promise<TaskWithSubtasks | null> {
  const rows = await db.query<any>('SELECT * FROM tasks WHERE id = ? LIMIT 1', [id]);
  const row = rows[0];
  if (!row) return null;
  const subtasks = await db.query<any>('SELECT * FROM subtasks WHERE task_id = ? ORDER BY sort_order ASC, created_at ASC', [id]);
  return { ...mapTask(row), subtasks: subtasks.map(mapSubtask) };
}

export async function createTask(input: TaskInput): Promise<TaskWithSubtasks> {
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO tasks (id, title, description, due_date, due_time, priority, category, status, repeat_rule, repeat_days, reminder_minutes, estimated_minutes, preferred_time, available_days, flexibility, project_id, original_due_date, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.title.trim(),
      input.description?.trim() ?? '',
      input.dueDate || null,
      input.dueTime || null,
      input.priority ?? 'medium',
      input.category ?? 'personal',
      input.status ?? 'pending',
      input.repeatRule ?? 'none',
      input.repeatDays ? JSON.stringify(input.repeatDays) : null,
      input.reminderMinutes ?? null,
      input.estimatedMinutes != null && input.estimatedMinutes > 0 ? Math.round(input.estimatedMinutes) : null,
      input.preferredTime || null,
      input.availableDays && input.availableDays.length ? JSON.stringify(input.availableDays) : null,
      input.flexibility ?? 'flexible',
      input.projectId || null,
      input.dueDate || null,
      input.status === 'completed' ? ts : null,
      ts,
      ts,
    ],
  );
  await logActivity('task', id, 'created', `Tarefa criada: ${input.title.trim()}`);
  const task = await getTask(id);
  if (!task) throw new Error('Falha ao criar tarefa.');
  return task;
}

export async function updateTask(id: string, input: TaskInput): Promise<TaskWithSubtasks> {
  const existing = await getTask(id);
  if (!existing) throw new Error('Tarefa não encontrada.');
  const ts = nowIso();
  const nextStatus = input.status ?? existing.status;
  const completedAt = nextStatus === 'completed' ? (existing.completedAt ?? ts) : null;
  const estimated = input.estimatedMinutes === undefined ? existing.estimatedMinutes : input.estimatedMinutes;
  await db.run(
    `UPDATE tasks SET
      title = ?, description = ?, due_date = ?, due_time = ?, priority = ?, category = ?, status = ?,
      repeat_rule = ?, repeat_days = ?, reminder_minutes = ?, estimated_minutes = ?, preferred_time = ?, available_days = ?, flexibility = ?,
      project_id = ?, original_due_date = ?, completed_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      input.title.trim(),
      input.description?.trim() ?? '',
      input.dueDate || null,
      input.dueTime || null,
      input.priority ?? 'medium',
      input.category ?? 'personal',
      nextStatus,
      input.repeatRule ?? 'none',
      input.repeatDays ? JSON.stringify(input.repeatDays) : null,
      input.reminderMinutes ?? null,
      estimated != null && estimated > 0 ? Math.round(estimated) : null,
      input.preferredTime === undefined ? existing.preferredTime : (input.preferredTime || null),
      input.availableDays === undefined
        ? (existing.availableDays ? JSON.stringify(existing.availableDays) : null)
        : (input.availableDays && input.availableDays.length ? JSON.stringify(input.availableDays) : null),
      input.flexibility ?? existing.flexibility,
      input.projectId === undefined ? existing.projectId : (input.projectId || null),
      input.dueDate && input.dueDate !== existing.dueDate ? (existing.dueDate === existing.originalDueDate ? input.dueDate : existing.originalDueDate) : existing.originalDueDate,
      completedAt,
      ts,
      id,
    ],
  );
  const task = await getTask(id);
  if (!task) throw new Error('Falha ao atualizar tarefa.');
  // Tarefa recorrente marcada como concluída: já agenda a próxima ocorrência.
  if (nextStatus === 'completed' && existing.status !== 'completed' && task.repeatRule !== 'none') {
    await spawnNextOccurrence(task);
  }
  return task;
}

/**
 * Cria a próxima ocorrência de uma tarefa recorrente (subtarefas reiniciadas),
 * sem duplicar se já existir uma ocorrência futura equivalente.
 */
export async function spawnNextOccurrence(task: TaskWithSubtasks, nextDueArg?: string | null): Promise<string | null> {
  if (task.repeatRule === 'none') return null;
  const base = task.dueDate ?? todayISO();
  const nextDue = nextDueArg ?? nextOccurrenceDate(task, base);
  if (!nextDue || nextDue === task.dueDate) return null;
  const existing = await db.query<any>(
    `SELECT id FROM tasks WHERE title = ? AND repeat_rule = ? AND due_date = ? AND status != 'cancelled' LIMIT 1`,
    [task.title, task.repeatRule, nextDue],
  );
  if (existing.length > 0) return null;
  const ts = nowIso();
  const id = createId();
  await db.run(
    `INSERT INTO tasks (id, title, description, due_date, due_time, priority, category, status, repeat_rule, repeat_days, reminder_minutes, estimated_minutes, preferred_time, available_days, flexibility, project_id, original_due_date, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    [
      id, task.title, task.description, nextDue, task.dueTime, task.priority, task.category,
      task.repeatRule,
      task.repeatDays ? JSON.stringify(repeatDaysOf(task.repeatDays)) : null,
      task.reminderMinutes, task.estimatedMinutes, task.preferredTime,
      task.availableDays && task.availableDays.length ? JSON.stringify(task.availableDays) : null,
      task.flexibility, task.projectId, nextDue, ts, ts,
    ],
  );
  for (const [index, sub] of task.subtasks.entries()) {
    if (sub.completed) continue;
    await db.run(
      'INSERT INTO subtasks (id, task_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
      [createId(), id, sub.title, index, ts, ts],
    );
  }
  await logActivity('task', id, 'recurrence', `Próxima ocorrência de "${task.title}" criada para ${nextDue}`);
  return id;
}

function repeatDaysOf(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  } catch { return []; }
}

/**
 * Conclui automaticamente tarefas recorrentes cujo horário passou há mais que `graceMinutes`,
 * criando a próxima ocorrência futura. Tarefas comuns não são alteradas.
 */
export async function autoCompleteStaleRecurringTasks(
  now: Date = new Date(),
  graceMinutes: number = 180,
): Promise<number> {
  const stale = findStaleRecurringTasks(await listTasks(), now, graceMinutes);
  if (stale.length === 0) return 0;
  const ts = nowIso();
  for (const { task, nextDue } of stale) {
    await db.run(
      "UPDATE tasks SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?",
      [ts, ts, task.id],
    );
    await logActivity(
      'task', task.id, 'auto_completed',
      `Tarefa recorrente concluída automaticamente (${graceMinutes} min após ${task.dueDate}${task.dueTime ? ` ${task.dueTime.slice(0, 5)}` : ''}): ${task.title}`,
    );
    await spawnNextOccurrence(task, nextDue);
  }
  return stale.length;
}

export async function deleteTask(id: string): Promise<void> {
  const task = await getTask(id);
  await db.run('DELETE FROM tasks WHERE id = ?', [id]);
  if (task) {
    recordRecentDeletion({ kind: 'task', label: task.title, deletedAt: nowIso(), payload: task });
  }
}

/**
 * Restaura uma tarefa apagada recentemente (com subtarefas), a partir do
 * registro da lixeira local. Se a tarefa ainda existir, apenas descarta o registro.
 */
export async function restoreDeletedTask(deletionId: string): Promise<TaskWithSubtasks> {
  const entry = findRecentDeletion(deletionId);
  if (!entry || entry.kind !== 'task') throw new Error('Exclusão recente não encontrada.');
  const task = entry.payload as TaskWithSubtasks;
  if (!task || typeof task.id !== 'string' || !task.title) throw new Error('Registro de exclusão inválido.');
  const existing = await getTask(task.id);
  if (!existing) {
    const ts = nowIso();
    const ops = [{
      sql: `INSERT INTO tasks (id, title, description, due_date, due_time, priority, category, status, repeat_rule, repeat_days, reminder_minutes, estimated_minutes, preferred_time, available_days, flexibility, project_id, original_due_date, completed_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        task.id, task.title, task.description ?? '', task.dueDate, task.dueTime, task.priority, task.category, task.status,
        task.repeatRule ?? 'none', task.repeatDays, task.reminderMinutes, task.estimatedMinutes, task.preferredTime,
        task.availableDays ? JSON.stringify(task.availableDays) : null, task.flexibility ?? 'flexible', task.projectId ?? null,
        task.originalDueDate ?? null, task.completedAt ?? null, task.createdAt || ts, task.updatedAt || ts,
      ] as Array<string | number | null>,
    }];
    for (const [index, sub] of (task.subtasks ?? []).entries()) {
      ops.push({
        sql: 'INSERT INTO subtasks (id, task_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        params: [sub.id, task.id, sub.title, sub.completed ? 1 : 0, sub.sortOrder ?? index, sub.createdAt || ts, sub.updatedAt || ts] as Array<string | number | null>,
      });
    }
    try {
      await db.batch(ops);
    } catch (err) {
      // Projeto vinculado pode ter sido apagado: restaura a tarefa sem o vínculo quebrado.
      if (task.projectId) {
        await db.batch(ops.map((op, i) => (i === 0 ? { ...op, params: op.params!.map((v, idx) => (idx === 15 ? null : v)) } : { ...op, sql: op.sql.replace('INSERT INTO subtasks', 'INSERT OR IGNORE INTO subtasks') })));
      } else throw err;
    }
    await logActivity('task', task.id, 'created', `Tarefa restaurada: ${task.title}`);
  }
  removeRecentDeletion(deletionId);
  const restored = await getTask(task.id);
  if (!restored) throw new Error('Não foi possível restaurar a tarefa.');
  return restored;
}

export async function setTaskStatus(id: string, status: TaskStatus): Promise<void> {
  const ts = nowIso();
  await db.run(
    'UPDATE tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
    [status, status === 'completed' ? ts : null, ts, id],
  );
}

export async function toggleTaskCompleted(id: string): Promise<TaskWithSubtasks | null> {
  const task = await getTask(id);
  if (!task) return null;
  const next: TaskStatus = task.status === 'completed' ? 'pending' : 'completed';
  await setTaskStatus(id, next);
  await logActivity(
    'task', id, next === 'completed' ? 'completed' : 'reopened',
    next === 'completed' ? `Tarefa concluída: ${task.title}` : `Tarefa reaberta: ${task.title}`,
  );
  if (next === 'completed' && task.repeatRule !== 'none') {
    await spawnNextOccurrence(task, nextOccurrenceAfter(task, task.dueDate ?? todayISO(), todayISO()));
  }
  return getTask(id);
}

export interface CompleteTaskOutcome {
  task: TaskWithSubtasks;
  previousStatus: TaskStatus;
  /** Próxima ocorrência criada (tarefa recorrente), para poder desfazer junto. */
  spawnedId: string | null;
}

/**
 * Conclui uma tarefa devolvendo informação suficiente para desfazer a ação
 * (inclusive removendo a próxima ocorrência criada em uma recorrente).
 */
export async function completeTaskWithUndoInfo(id: string): Promise<CompleteTaskOutcome> {
  const task = await getTask(id);
  if (!task) throw new Error('Tarefa não encontrada.');
  if (task.status === 'completed') throw new Error('Essa tarefa já está concluída.');
  const previousStatus = task.status;
  await setTaskStatus(id, 'completed');
  await logActivity('task', id, 'completed', `Tarefa concluída: ${task.title}`);
  let spawnedId: string | null = null;
  if (task.repeatRule !== 'none') {
    spawnedId = await spawnNextOccurrence(task, nextOccurrenceAfter(task, task.dueDate ?? todayISO(), todayISO()));
  }
  const updated = await getTask(id);
  if (!updated) throw new Error('Falha ao concluir tarefa.');
  return { task: updated, previousStatus, spawnedId };
}

export async function undoTaskCompletion(id: string, previousStatus: TaskStatus, spawnedId: string | null): Promise<void> {
  const task = await getTask(id);
  if (!task) throw new Error('Tarefa não encontrada para desfazer.');
  if (spawnedId) {
    await db.run('DELETE FROM subtasks WHERE task_id = ?', [spawnedId]);
    await db.run('DELETE FROM tasks WHERE id = ?', [spawnedId]);
  }
  const ts = nowIso();
  await db.run(
    'UPDATE tasks SET status = ?, completed_at = NULL, updated_at = ? WHERE id = ?',
    [previousStatus, ts, id],
  );
  await logActivity('task', id, 'reopened', `Conclusão desfeita: ${task.title}`);
}

export interface PostponeSnapshot {
  dueDate: string | null;
  originalDueDate: string | null;
  postponeCount: number;
  status: TaskStatus;
  completedAt: string | null;
}

/** Desfaz um adiamento, devolvendo prazo, contador e status anteriores. */
export async function undoTaskPostpone(id: string, snapshot: PostponeSnapshot): Promise<TaskWithSubtasks> {
  const task = await getTask(id);
  if (!task) throw new Error('Tarefa não encontrada para desfazer.');
  await db.run(
    'UPDATE tasks SET due_date = ?, original_due_date = ?, postpone_count = ?, status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
    [snapshot.dueDate, snapshot.originalDueDate, snapshot.postponeCount, snapshot.status, snapshot.completedAt, nowIso(), id],
  );
  await logActivity('task', id, 'updated', `Adiamento desfeito: ${task.title} voltou para ${snapshot.dueDate ?? 'sem prazo'}`);
  const updated = await getTask(id);
  if (!updated) throw new Error('Falha ao desfazer adiamento.');
  return updated;
}

/** Remove uma tarefa criada por engano (com subtarefas), usada pelo desfazer do assistente. */
export async function deleteTaskCascade(id: string): Promise<void> {
  await db.run('DELETE FROM subtasks WHERE task_id = ?', [id]);
  await db.run('DELETE FROM tasks WHERE id = ?', [id]);
}

function addDaysTo(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Adia a tarefa mantendo memória: guarda o prazo original, incrementa o contador de adiamentos
 * e move o prazo para frente (nunca exclui a tarefa).
 */
export async function postponeTask(id: string, days = 1, today: string = todayISO()): Promise<TaskWithSubtasks> {
  const task = await getTask(id);
  if (!task) throw new Error('Tarefa não encontrada.');
  const base = task.dueDate && task.dueDate > today ? task.dueDate : today;
  const nextDue = addDaysTo(base, Math.max(1, Math.round(days)));
  const original = task.originalDueDate ?? task.dueDate ?? null;
  const ts = nowIso();
  await db.run(
    'UPDATE tasks SET due_date = ?, original_due_date = ?, postpone_count = ?, status = ?, completed_at = NULL, updated_at = ? WHERE id = ?',
    [nextDue, original, task.postponeCount + 1, 'pending', ts, id],
  );
  await logActivity(
    'task', id, 'postponed',
    `Tarefa adiada (${task.postponeCount + 1}ª vez): ${task.title} — prazo ${task.dueDate ?? 'sem data'} → ${nextDue}`,
  );
  const updated = await getTask(id);
  if (!updated) throw new Error('Falha ao adiar tarefa.');
  return updated;
}

export async function addSubtask(taskId: string, title: string): Promise<Subtask> {
  const ts = nowIso();
  const id = createId();
  const rows = await db.query<any>('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM subtasks WHERE task_id = ?', [taskId]);
  const nextOrder = Number(rows[0]?.max_order ?? -1) + 1;
  await db.run(
    'INSERT INTO subtasks (id, task_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
    [id, taskId, title.trim(), nextOrder, ts, ts],
  );
  const created = await db.query<any>('SELECT * FROM subtasks WHERE id = ? LIMIT 1', [id]);
  return mapSubtask(created[0]);
}

export async function toggleSubtask(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT completed FROM subtasks WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  const current = Number(rows[0].completed) === 1;
  await db.run('UPDATE subtasks SET completed = ?, updated_at = ? WHERE id = ?', [current ? 0 : 1, nowIso(), id]);
}

export async function deleteSubtask(id: string): Promise<void> {
  await db.run('DELETE FROM subtasks WHERE id = ?', [id]);
}

export async function getTaskCounts(): Promise<{ pending: number; overdue: number; completedToday: number; today: number }> {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;
  const pendingRows = await db.query<any>(`SELECT COUNT(*) as c FROM tasks WHERE status IN ('pending','in_progress','postponed')`);
  const overdueRows = await db.query<any>(
    `SELECT COUNT(*) as c FROM tasks WHERE status IN ('pending','in_progress','postponed') AND due_date IS NOT NULL AND due_date < ?`,
    [todayStr],
  );
  const completedTodayRows = await db.query<any>(
    `SELECT COUNT(*) as c FROM tasks WHERE status = 'completed' AND completed_at IS NOT NULL AND substr(completed_at,1,10) = ?`,
    [todayStr],
  );
  const todayRows = await db.query<any>(
    `SELECT COUNT(*) as c FROM tasks WHERE due_date = ? AND status != 'cancelled'`,
    [todayStr],
  );
  return {
    pending: Number(pendingRows[0]?.c ?? 0),
    overdue: Number(overdueRows[0]?.c ?? 0),
    completedToday: Number(completedTodayRows[0]?.c ?? 0),
    today: Number(todayRows[0]?.c ?? 0),
  };
}
