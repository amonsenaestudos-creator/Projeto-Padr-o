import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { Assignment, AssignmentStep, AssignmentWithSteps, AssignmentStatus } from '@/types';

export interface AssignmentInput {
  title: string;
  description?: string;
  teacherName?: string;
  dueDate?: string | null;
  priority?: Assignment['priority'];
  status?: AssignmentStatus;
  notes?: string;
}

const mapAssignment = (r: any): Assignment => ({
  id: String(r.id),
  subjectId: r.subject_id ?? null,
  title: String(r.title),
  description: String(r.description ?? ''),
  teacherName: String(r.teacher_name ?? ''),
  dueDate: r.due_date ?? null,
  priority: (r.priority ?? 'medium') as Assignment['priority'],
  status: (r.status ?? 'not_started') as AssignmentStatus,
  notes: String(r.notes ?? ''),
  createdAt: String(r.created_at),
  updatedAt: String(r.updated_at),
});

const mapStep = (r: any): AssignmentStep => ({
  id: String(r.id),
  assignmentId: String(r.assignment_id),
  title: String(r.title),
  completed: Number(r.completed) === 1,
  sortOrder: Number(r.sort_order ?? 0),
  createdAt: String(r.created_at),
  updatedAt: String(r.updated_at),
});

export function isAssignmentDone(a: Assignment): boolean {
  return a.status === 'completed' || a.status === 'delivered';
}

export function isAssignmentOverdue(a: Assignment, today: string): boolean {
  return !!a.dueDate && !isAssignmentDone(a) && a.dueDate < today;
}

export async function listAssignments(): Promise<AssignmentWithSteps[]> {
  const rows = await db.query<any>(
    `SELECT * FROM assignments ORDER BY
       CASE WHEN status IN ('completed','delivered') THEN 1 ELSE 0 END,
       CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
       due_date ASC, created_at DESC`,
  );
  const steps = await db.query<any>('SELECT * FROM assignment_steps ORDER BY sort_order ASC, created_at ASC');
  const byAssignment = new Map<string, AssignmentStep[]>();
  for (const s of steps.map(mapStep)) {
    const arr = byAssignment.get(s.assignmentId) ?? [];
    arr.push(s);
    byAssignment.set(s.assignmentId, arr);
  }
  return rows.map((r) => ({ ...mapAssignment(r), steps: byAssignment.get(String(r.id)) ?? [] }));
}

export async function getAssignment(id: string): Promise<AssignmentWithSteps | null> {
  const rows = await db.query<any>('SELECT * FROM assignments WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return null;
  const steps = await db.query<any>('SELECT * FROM assignment_steps WHERE assignment_id = ? ORDER BY sort_order ASC', [id]);
  return { ...mapAssignment(rows[0]), steps: steps.map(mapStep) };
}

export async function createAssignment(input: AssignmentInput): Promise<AssignmentWithSteps> {
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO assignments (id, title, description, teacher_name, due_date, priority, status, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.title.trim(), input.description?.trim() ?? '', input.teacherName?.trim() ?? '',
     input.dueDate || null, input.priority ?? 'medium', input.status ?? 'not_started', input.notes?.trim() ?? '', ts, ts],
  );
  const created = await getAssignment(id);
  if (!created) throw new Error('Falha ao criar trabalho.');
  return created;
}

export async function updateAssignment(id: string, input: AssignmentInput): Promise<void> {
  await db.run(
    `UPDATE assignments SET title = ?, description = ?, teacher_name = ?, due_date = ?, priority = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?`,
    [input.title.trim(), input.description?.trim() ?? '', input.teacherName?.trim() ?? '',
     input.dueDate || null, input.priority ?? 'medium', input.status ?? 'not_started', input.notes?.trim() ?? '', nowIso(), id],
  );
}

export async function deleteAssignment(id: string): Promise<void> {
  await db.run('DELETE FROM assignments WHERE id = ?', [id]);
}

export async function addStep(assignmentId: string, title: string): Promise<void> {
  const ts = nowIso();
  const rows = await db.query<any>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM assignment_steps WHERE assignment_id = ?', [assignmentId]);
  const order = Number(rows[0]?.m ?? -1) + 1;
  await db.run(
    'INSERT INTO assignment_steps (id, assignment_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
    [createId(), assignmentId, title.trim(), order, ts, ts],
  );
}

export async function toggleStep(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT completed FROM assignment_steps WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  const cur = Number(rows[0].completed) === 1;
  await db.run('UPDATE assignment_steps SET completed = ?, updated_at = ? WHERE id = ?', [cur ? 0 : 1, nowIso(), id]);
}

export async function deleteStep(id: string): Promise<void> {
  await db.run('DELETE FROM assignment_steps WHERE id = ?', [id]);
}
