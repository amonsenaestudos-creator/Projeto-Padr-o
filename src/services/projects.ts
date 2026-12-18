import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { Project, ProjectNote, ProjectStatus, ProjectStep, ProjectWithDetails } from '@/types';
import { logActivity } from './history';

export interface ProjectInput {
  name: string;
  description?: string;
  objective?: string;
  status?: ProjectStatus;
  dueDate?: string | null;
  color?: string;
}

function mapProject(row: any): Project {
  return {
    id: String(row.id), name: String(row.name), description: String(row.description ?? ''),
    objective: String(row.objective ?? ''), status: (row.status ?? 'active') as ProjectStatus,
    dueDate: row.due_date ?? null, color: String(row.color ?? 'sage'),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}
function mapStep(row: any): ProjectStep {
  return {
    id: String(row.id), projectId: String(row.project_id), title: String(row.title),
    completed: Number(row.completed) === 1, sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}
function mapNote(row: any): ProjectNote {
  return {
    id: String(row.id), projectId: String(row.project_id), content: String(row.content ?? ''),
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

export async function listProjects(): Promise<ProjectWithDetails[]> {
  const rows = await db.query<any>('SELECT * FROM projects ORDER BY CASE status WHEN \'active\' THEN 0 WHEN \'paused\' THEN 1 ELSE 2 END, due_date IS NULL, due_date ASC, name ASC');
  const steps = (await db.query<any>('SELECT * FROM project_steps ORDER BY sort_order ASC, created_at ASC')).map(mapStep);
  const notes = (await db.query<any>('SELECT * FROM project_notes ORDER BY created_at DESC')).map(mapNote);
  const stepsBy = new Map<string, ProjectStep[]>();
  for (const s of steps) stepsBy.set(s.projectId, [...(stepsBy.get(s.projectId) ?? []), s]);
  const notesBy = new Map<string, ProjectNote[]>();
  for (const n of notes) notesBy.set(n.projectId, [...(notesBy.get(n.projectId) ?? []), n]);
  return rows.map((r) => ({ ...mapProject(r), steps: stepsBy.get(String(r.id)) ?? [], notes: notesBy.get(String(r.id)) ?? [] }));
}

/** Progresso real do projeto: etapas concluídas / total (0 quando ainda não há etapas). */
export function projectProgress(project: Pick<ProjectWithDetails, 'steps'>): { done: number; total: number; pct: number } {
  const total = project.steps.length;
  const done = project.steps.filter((s) => s.completed).length;
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export async function createProject(input: ProjectInput): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error('O nome do projeto é obrigatório.');
  const id = createId();
  const ts = nowIso();
  await db.run(
    'INSERT INTO projects (id, name, description, objective, status, due_date, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, name, input.description?.trim() ?? '', input.objective?.trim() ?? '', input.status ?? 'active', input.dueDate || null, input.color ?? 'sage', ts, ts],
  );
  await logActivity('project', id, 'created', `Projeto criado: ${name}`);
  return id;
}

export async function updateProject(id: string, input: ProjectInput): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error('O nome do projeto é obrigatório.');
  const rows = await db.query<any>('SELECT * FROM projects WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) throw new Error('Projeto não encontrado.');
  const status = input.status ?? rows[0].status;
  await db.run(
    'UPDATE projects SET name = ?, description = ?, objective = ?, status = ?, due_date = ?, color = ?, updated_at = ? WHERE id = ?',
    [name, input.description?.trim() ?? '', input.objective?.trim() ?? '', status, input.dueDate || null, input.color ?? rows[0].color ?? 'sage', nowIso(), id],
  );
  await logActivity('project', id, 'updated', `Projeto atualizado: ${name}${status !== rows[0].status ? ` (status: ${status})` : ''}`);
}

export async function deleteProject(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT name FROM projects WHERE id = ? LIMIT 1', [id]);
  // Tarefas vinculadas são preservadas; apenas perdem o vínculo.
  await db.run('UPDATE tasks SET project_id = NULL, updated_at = ? WHERE project_id = ?', [nowIso(), id]);
  await db.run('DELETE FROM projects WHERE id = ?', [id]);
  if (rows[0]) await logActivity('project', id, 'deleted', `Projeto excluído: ${rows[0].name} (tarefas mantidas sem vínculo)`);
}

export async function addProjectStep(projectId: string, title: string): Promise<void> {
  const clean = title.trim();
  if (!clean) return;
  const rows = await db.query<any>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM project_steps WHERE project_id = ?', [projectId]);
  const ts = nowIso();
  await db.run(
    'INSERT INTO project_steps (id, project_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
    [createId(), projectId, clean, Number(rows[0]?.m ?? -1) + 1, ts, ts],
  );
}

export async function toggleProjectStep(stepId: string): Promise<void> {
  const rows = await db.query<any>('SELECT completed FROM project_steps WHERE id = ? LIMIT 1', [stepId]);
  if (!rows[0]) return;
  const done = Number(rows[0].completed) === 1;
  await db.run('UPDATE project_steps SET completed = ?, updated_at = ? WHERE id = ?', [done ? 0 : 1, nowIso(), stepId]);
}

export async function deleteProjectStep(stepId: string): Promise<void> {
  await db.run('DELETE FROM project_steps WHERE id = ?', [stepId]);
}

export async function addProjectNote(projectId: string, content: string): Promise<void> {
  const clean = content.trim();
  if (!clean) return;
  const ts = nowIso();
  await db.run(
    'INSERT INTO project_notes (id, project_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [createId(), projectId, clean, ts, ts],
  );
}

export async function deleteProjectNote(noteId: string): Promise<void> {
  await db.run('DELETE FROM project_notes WHERE id = ?', [noteId]);
}
