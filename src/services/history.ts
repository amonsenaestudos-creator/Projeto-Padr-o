import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { ActivityLogEntry } from '@/types';

export type HistoryEntity = 'task' | 'project' | 'inbox' | 'block' | 'event' | 'note' | 'routine' | 'habit' | 'workout' | 'subject' | 'assignment' | 'review' | 'system';

/** Registra uma alteração importante para consulta posterior (histórico). Nunca lança erro para não quebrar a ação principal. */
export async function logActivity(entity: HistoryEntity | string, entityId: string | null, action: string, summary: string): Promise<void> {
  try {
    await db.run(
      'INSERT INTO activity_log (id, entity, entity_id, action, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [createId(), entity, entityId, action, summary.slice(0, 500), nowIso()],
    );
  } catch {
    /* histórico é complementar: falha aqui não deve interromper a operação principal */
  }
}

export async function listActivity(limit = 100): Promise<ActivityLogEntry[]> {
  const rows = await db.query<any>('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?', [Math.max(1, Math.min(500, limit))]);
  return rows.map((r) => ({
    id: String(r.id), entity: String(r.entity), entityId: r.entity_id ? String(r.entity_id) : null,
    action: String(r.action), summary: String(r.summary ?? ''), createdAt: String(r.created_at),
  }));
}

export async function clearActivity(): Promise<void> {
  await db.run('DELETE FROM activity_log');
}
