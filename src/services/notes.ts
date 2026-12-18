import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { Note } from '@/types';

export interface NoteInput { title: string; content: string; category: string; tags: string[]; pinned: boolean; }

const mapNote = (r: any): Note => ({
  id: String(r.id), title: String(r.title), content: String(r.content ?? ''), category: String(r.category ?? 'personal'),
  tags: safeTags(r.tags), pinned: Number(r.pinned) === 1, createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});
function safeTags(raw: unknown): string[] {
  try { const v = JSON.parse(String(raw ?? '[]')); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}

export async function listNotes(): Promise<Note[]> {
  const rows = await db.query<any>('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC');
  return rows.map(mapNote);
}
export async function createNote(i: NoteInput): Promise<void> {
  const ts = nowIso();
  await db.run('INSERT INTO notes (id, title, content, category, tags, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [createId(), i.title.trim(), i.content, i.category, JSON.stringify(i.tags), i.pinned ? 1 : 0, ts, ts]);
}
export async function updateNote(id: string, i: NoteInput): Promise<void> {
  await db.run('UPDATE notes SET title = ?, content = ?, category = ?, tags = ?, pinned = ?, updated_at = ? WHERE id = ?',
    [i.title.trim(), i.content, i.category, JSON.stringify(i.tags), i.pinned ? 1 : 0, nowIso(), id]);
}
export async function deleteNote(id: string): Promise<void> { await db.run('DELETE FROM notes WHERE id = ?', [id]); }
export async function togglePinned(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT pinned FROM notes WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  await db.run('UPDATE notes SET pinned = ?, updated_at = ? WHERE id = ?', [Number(rows[0].pinned) === 1 ? 0 : 1, nowIso(), id]);
}
