import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { EventItem } from '@/types';

export interface EventInput {
  title: string;
  description?: string;
  type: EventItem['type'];
  startDate: string;
  startTime?: string | null;
  endDate?: string | null;
  endTime?: string | null;
  location?: string;
  relatedSubjectId?: string | null;
}

function mapEvent(row: any): EventItem {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description ?? ''),
    type: (row.type ?? 'personal') as EventItem['type'],
    startDate: String(row.start_date),
    startTime: row.start_time ?? null,
    endDate: row.end_date ?? null,
    endTime: row.end_time ?? null,
    location: String(row.location ?? ''),
    relatedSubjectId: row.related_subject_id ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listEvents(from: string, to: string): Promise<EventItem[]> {
  const rows = await db.query<any>(
    `SELECT * FROM events WHERE start_date BETWEEN ? AND ? ORDER BY start_date ASC, start_time ASC`,
    [from, to],
  );
  return rows.map(mapEvent);
}

export async function createEvent(input: EventInput): Promise<EventItem> {
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO events (id, title, description, type, start_date, start_time, end_date, end_time, location, related_subject_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.title.trim(), input.description?.trim() ?? '', input.type, input.startDate,
     input.startTime || null, input.endDate || null, input.endTime || null,
     input.location?.trim() ?? '', input.relatedSubjectId ?? null, ts, ts],
  );
  const rows = await db.query<any>('SELECT * FROM events WHERE id = ? LIMIT 1', [id]);
  return mapEvent(rows[0]);
}

export async function updateEvent(id: string, input: EventInput): Promise<void> {
  await db.run(
    `UPDATE events SET title = ?, description = ?, type = ?, start_date = ?, start_time = ?, end_date = ?, end_time = ?, location = ?, related_subject_id = ?, updated_at = ? WHERE id = ?`,
    [input.title.trim(), input.description?.trim() ?? '', input.type, input.startDate,
     input.startTime || null, input.endDate || null, input.endTime || null,
     input.location?.trim() ?? '', input.relatedSubjectId ?? null, nowIso(), id],
  );
}

export async function deleteEvent(id: string): Promise<void> {
  await db.run('DELETE FROM events WHERE id = ?', [id]);
}
