import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { InboxItem, InboxKind, InboxStatus } from '@/types';
import { logActivity } from './history';
import { createTask } from './tasks';
import { createEvent } from './events';
import { createNote } from './notes';
import { createProject } from './projects';

export const INBOX_KIND_LABEL: Record<InboxKind, string> = {
  idea: 'Ideia', reminder: 'Lembrete', task: 'Tarefa', event: 'Compromisso', note: 'Anotação', problem: 'Problema',
};

const KINDS: InboxKind[] = ['idea', 'reminder', 'task', 'event', 'note', 'problem'];

function mapItem(row: any): InboxItem {
  const kind = KINDS.includes(row.kind) ? (row.kind as InboxKind) : 'idea';
  return {
    id: String(row.id), content: String(row.content), kind,
    status: (row.status ?? 'pending') as InboxStatus,
    processedTo: row.processed_to ?? null,
    createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  };
}

export async function listInbox(): Promise<InboxItem[]> {
  const rows = await db.query<any>('SELECT * FROM inbox_items ORDER BY CASE status WHEN \'pending\' THEN 0 WHEN \'processed\' THEN 1 ELSE 2 END, created_at DESC');
  return rows.map(mapItem);
}

export async function addInbox(content: string, kind: InboxKind = 'idea'): Promise<InboxItem> {
  const clean = content.trim();
  if (!clean) throw new Error('Escreva algo para guardar na caixa de entrada.');
  const id = createId();
  const ts = nowIso();
  await db.run(
    'INSERT INTO inbox_items (id, content, kind, status, processed_to, created_at, updated_at) VALUES (?, ?, ?, \'pending\', NULL, ?, ?)',
    [id, clean.slice(0, 1000), kind, ts, ts],
  );
  const rows = await db.query<any>('SELECT * FROM inbox_items WHERE id = ? LIMIT 1', [id]);
  return mapItem(rows[0]);
}

export async function updateInbox(id: string, content: string, kind: InboxKind): Promise<void> {
  const clean = content.trim();
  if (!clean) throw new Error('O conteúdo não pode ficar vazio.');
  await db.run('UPDATE inbox_items SET content = ?, kind = ?, updated_at = ? WHERE id = ?', [clean.slice(0, 1000), kind, nowIso(), id]);
}

export async function setInboxStatus(id: string, status: InboxStatus): Promise<void> {
  await db.run('UPDATE inbox_items SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
}

export async function deleteInbox(id: string): Promise<void> {
  await db.run('DELETE FROM inbox_items WHERE id = ?', [id]);
}

export type InboxTarget = 'task' | 'event' | 'note' | 'project';

/**
 * Converte um item da caixa de entrada em tarefa, compromisso (hoje), anotação ou projeto.
 * O item original é preservado e marcado como processado, com registro do destino e do histórico.
 */
export async function convertInboxItem(item: InboxItem, target: InboxTarget): Promise<string> {
  const content = item.content.trim();
  if (!content) throw new Error('Item vazio.');
  let targetId = '';
  let label = '';
  if (target === 'task') {
    // Se o texto tiver prazo no formato AAAA-MM-DD no final, usa como prazo.
    const match = content.match(/\s(\d{4}-\d{2}-\d{2})\s*$/);
    const title = match ? content.slice(0, match.index).trim() : content;
    const task = await createTask({ title: title || content, dueDate: match ? match[1]! : null, category: item.kind === 'problem' ? 'personal' : 'personal' });
    targetId = task.id;
    label = 'Tarefa';
  } else if (target === 'event') {
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const ev = await createEvent({ title: content, type: 'appointment', startDate: todayStr, startTime: null, endTime: null, endDate: null, location: '', description: '', relatedSubjectId: null });
    targetId = ev.id;
    label = 'Compromisso';
  } else if (target === 'note') {
    await createNote({ title: content.slice(0, 60), content, category: 'personal', tags: [], pinned: false });
    label = 'Anotação';
  } else {
    targetId = await createProject({ name: content.slice(0, 80), description: content, objective: '', status: 'active', dueDate: null });
    label = 'Projeto';
  }
  await db.run(
    'UPDATE inbox_items SET status = \'processed\', processed_to = ?, updated_at = ? WHERE id = ?',
    [`${label}: ${content.slice(0, 80)}`, nowIso(), item.id],
  );
  await logActivity('inbox', item.id, 'converted', `Item da caixa convertido em ${label.toLowerCase()}: ${content.slice(0, 80)}`);
  return targetId;
}
