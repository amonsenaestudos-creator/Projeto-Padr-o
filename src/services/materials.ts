import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { MaterialKind, SubjectMaterial } from '@/types';

export const MATERIAL_KINDS: MaterialKind[] = ['note', 'link', 'summary', 'material'];
export const MATERIAL_LABEL: Record<MaterialKind, string> = {
  note: 'Anotação', link: 'Link', summary: 'Resumo', material: 'Material',
};

function mapMaterial(r: any): SubjectMaterial {
  const kind = MATERIAL_KINDS.includes(r.kind) ? (r.kind as MaterialKind) : 'note';
  return {
    id: String(r.id), subjectId: String(r.subject_id), title: String(r.title),
    content: String(r.content ?? ''), kind,
    createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}

export async function listMaterials(subjectId?: string): Promise<SubjectMaterial[]> {
  const rows = subjectId
    ? await db.query<any>('SELECT * FROM subject_materials WHERE subject_id = ? ORDER BY updated_at DESC', [subjectId])
    : await db.query<any>('SELECT * FROM subject_materials ORDER BY updated_at DESC');
  return rows.map(mapMaterial);
}

export async function createMaterial(subjectId: string, input: { title: string; content?: string; kind?: MaterialKind }): Promise<string> {
  const title = input.title.trim();
  if (!title) throw new Error('Dê um título ao material.');
  const id = createId();
  const ts = nowIso();
  await db.run(
    'INSERT INTO subject_materials (id, subject_id, title, content, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, subjectId, title, input.content?.trim() ?? '', input.kind ?? 'note', ts, ts],
  );
  return id;
}

export async function updateMaterial(id: string, input: { title: string; content?: string; kind?: MaterialKind }): Promise<void> {
  const title = input.title.trim();
  if (!title) throw new Error('Dê um título ao material.');
  await db.run(
    'UPDATE subject_materials SET title = ?, content = ?, kind = ?, updated_at = ? WHERE id = ?',
    [title, input.content?.trim() ?? '', input.kind ?? 'note', nowIso(), id],
  );
}

export async function deleteMaterial(id: string): Promise<void> {
  await db.run('DELETE FROM subject_materials WHERE id = ?', [id]);
}
