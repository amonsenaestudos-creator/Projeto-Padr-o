import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { Note } from '@/types';
import { findRecentDeletion, listRecentDeletionsOf, recordRecentDeletion, removeRecentDeletion } from './recentDeletions';
import { deleteLinksForItem } from './library';
import { logActivity } from './history';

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
export async function createNote(i: NoteInput): Promise<string> {
  const ts = nowIso();
  const id = createId();
  await db.run('INSERT INTO notes (id, title, content, category, tags, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, i.title.trim(), i.content, i.category, JSON.stringify(i.tags), i.pinned ? 1 : 0, ts, ts]);
  return id;
}
export async function updateNote(id: string, i: NoteInput): Promise<void> {
  await db.run('UPDATE notes SET title = ?, content = ?, category = ?, tags = ?, pinned = ?, updated_at = ? WHERE id = ?',
    [i.title.trim(), i.content, i.category, JSON.stringify(i.tags), i.pinned ? 1 : 0, nowIso(), id]);
}
export async function deleteNote(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT * FROM notes WHERE id = ? LIMIT 1', [id]);
  if (rows[0]) {
    recordRecentDeletion({ kind: 'note', label: String(rows[0].title ?? 'Anotação'), deletedAt: nowIso(), payload: mapNote(rows[0]) });
  }
  await deleteLinksForItem(id, 'note');
  await db.run('DELETE FROM notes WHERE id = ?', [id]);
  await logActivity('note', id, 'deleted', `Anotação excluída: ${String(rows[0]?.title ?? id).slice(0, 80)}`);
}

/** Anotações apagadas que ainda podem ser restauradas (últimas 8 no total). */
export function listDeletedNotes(): Array<{ id: string; label: string; deletedAt: string }> {
  return listRecentDeletionsOf('note').map((entry) => ({ id: entry.id, label: entry.label, deletedAt: entry.deletedAt }));
}

/** Restaura uma anotação da lixeira. Devolve false quando o registro não existe mais. */
export async function restoreDeletedNote(deletionId: string): Promise<boolean> {
  const entry = findRecentDeletion(deletionId);
  if (!entry || entry.kind !== 'note') return false;
  const note = entry.payload as Note;
  if (!note?.id || !note.title) { removeRecentDeletion(entry.id); return false; }
  await db.run(
    'INSERT OR REPLACE INTO notes (id, title, content, category, tags, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [note.id, note.title, note.content ?? '', note.category ?? 'personal', JSON.stringify(note.tags ?? []), note.pinned ? 1 : 0, note.createdAt ?? nowIso(), note.updatedAt ?? nowIso()],
  );
  removeRecentDeletion(entry.id);
  await logActivity('note', note.id, 'restored', `Anotação restaurada: ${note.title.slice(0, 80)}`);
  return true;
}
export async function togglePinned(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT pinned FROM notes WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  await db.run('UPDATE notes SET pinned = ?, updated_at = ? WHERE id = ?', [Number(rows[0].pinned) === 1 ? 0 : 1, nowIso(), id]);
}
