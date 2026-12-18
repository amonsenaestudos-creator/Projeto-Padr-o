import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { PlanKind } from './smartPlanner';

export interface PlanBlock {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  kind: PlanKind;
  refId: string | null;
  detail: string;
  done: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlanBlockInput {
  startTime: string;
  endTime: string;
  title: string;
  kind: PlanKind;
  refId?: string | null;
  detail?: string;
}

const mapBlock = (r: any): PlanBlock => ({
  id: String(r.id), date: String(r.date), startTime: String(r.start_time), endTime: String(r.end_time),
  title: String(r.title), kind: (r.kind ?? 'custom') as PlanKind, refId: r.ref_id ?? null,
  detail: String(r.detail ?? ''), done: Number(r.done) === 1, createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

export async function listPlanBlocks(date: string): Promise<PlanBlock[]> {
  const rows = await db.query<any>('SELECT * FROM plan_blocks WHERE date = ? ORDER BY start_time ASC, created_at ASC', [date]);
  return rows.map(mapBlock);
}

export async function replacePlan(date: string, blocks: PlanBlockInput[]): Promise<void> {
  await db.run('DELETE FROM plan_blocks WHERE date = ?', [date]);
  const ts = nowIso();
  for (const b of blocks) {
    await db.run(
      `INSERT INTO plan_blocks (id, date, start_time, end_time, title, kind, ref_id, detail, done, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [createId(), date, b.startTime, b.endTime, b.title.trim(), b.kind, b.refId ?? null, b.detail ?? '', ts, ts],
    );
  }
}

export async function togglePlanBlock(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT done FROM plan_blocks WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  await db.run('UPDATE plan_blocks SET done = ?, updated_at = ? WHERE id = ?', [Number(rows[0].done) === 1 ? 0 : 1, nowIso(), id]);
}

export async function deletePlanBlock(id: string): Promise<void> {
  await db.run('DELETE FROM plan_blocks WHERE id = ?', [id]);
}

export async function clearPlan(date: string): Promise<void> {
  await db.run('DELETE FROM plan_blocks WHERE date = ?', [date]);
}
