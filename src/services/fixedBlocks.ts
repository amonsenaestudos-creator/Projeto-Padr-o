import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { EventItem, FixedBlock, FixedBlockKind } from '@/types';
import { logActivity } from './history';

export const FIXED_BLOCK_KINDS: FixedBlockKind[] = ['class', 'commute', 'commitment', 'rest', 'unavailable', 'custom'];
export const FIXED_BLOCK_LABEL: Record<FixedBlockKind, string> = {
  class: 'Aula', commute: 'Deslocamento', commitment: 'Compromisso fixo', rest: 'Descanso', unavailable: 'Indisponível', custom: 'Outro',
};

export interface FixedBlockInput {
  title: string;
  kind: FixedBlockKind;
  weekdays: number[];
  startTime: string;
  endTime: string;
  location?: string;
  subjectId?: string | null;
  active?: boolean;
}

function parseWeekdays(raw: unknown): number[] {
  try {
    const v = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) : [];
  } catch { return []; }
}

function mapBlock(r: any): FixedBlock {
  const kind = FIXED_BLOCK_KINDS.includes(r.kind) ? (r.kind as FixedBlockKind) : 'commitment';
  return {
    id: String(r.id), title: String(r.title), kind, weekdays: parseWeekdays(r.weekdays),
    startTime: String(r.start_time), endTime: String(r.end_time), location: String(r.location ?? ''),
    subjectId: r.subject_id ?? null, active: Number(r.active) === 1,
    createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}

export function validateFixedBlock(input: FixedBlockInput): string | null {
  if (!input.title.trim()) return 'Dê um nome ao bloqueio (ex.: "Aulas no IFBA", "Ônibus de volta").';
  if (!input.startTime || !input.endTime) return 'Informe início e fim do bloqueio.';
  if (input.endTime <= input.startTime) return 'O horário final precisa ser depois do inicial.';
  if (!input.weekdays || input.weekdays.length === 0) return 'Escolha ao menos um dia da semana.';
  return null;
}

export async function listFixedBlocks(): Promise<FixedBlock[]> {
  const rows = await db.query<any>('SELECT * FROM fixed_blocks ORDER BY active DESC, start_time ASC, title ASC');
  return rows.map(mapBlock);
}

export async function createFixedBlock(input: FixedBlockInput): Promise<string> {
  const error = validateFixedBlock(input);
  if (error) throw new Error(error);
  const id = createId();
  const ts = nowIso();
  const days = [...new Set(input.weekdays)].sort((a, b) => a - b);
  await db.run(
    `INSERT INTO fixed_blocks (id, title, kind, weekdays, start_time, end_time, location, subject_id, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.title.trim(), input.kind, JSON.stringify(days), input.startTime, input.endTime, input.location?.trim() ?? '', input.subjectId || null, input.active === false ? 0 : 1, ts, ts],
  );
  await logActivity('block', id, 'created', `Bloqueio fixo criado: ${input.title.trim()} (${input.startTime}–${input.endTime})`);
  return id;
}

export async function updateFixedBlock(id: string, input: FixedBlockInput): Promise<void> {
  const error = validateFixedBlock(input);
  if (error) throw new Error(error);
  const days = [...new Set(input.weekdays)].sort((a, b) => a - b);
  await db.run(
    `UPDATE fixed_blocks SET title = ?, kind = ?, weekdays = ?, start_time = ?, end_time = ?, location = ?, subject_id = ?, active = ?, updated_at = ? WHERE id = ?`,
    [input.title.trim(), input.kind, JSON.stringify(days), input.startTime, input.endTime, input.location?.trim() ?? '', input.subjectId || null, input.active === false ? 0 : 1, nowIso(), id],
  );
}

export async function setFixedBlockActive(id: string, active: boolean): Promise<void> {
  await db.run('UPDATE fixed_blocks SET active = ?, updated_at = ? WHERE id = ?', [active ? 1 : 0, nowIso(), id]);
}

export async function deleteFixedBlock(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT title FROM fixed_blocks WHERE id = ? LIMIT 1', [id]);
  await db.run('DELETE FROM fixed_blocks WHERE id = ?', [id]);
  if (rows[0]) await logActivity('block', id, 'deleted', `Bloqueio fixo removido: ${rows[0].title}`);
}

/* ----------------------------- funções puras ----------------------------- */

function weekdayOf(date: string): number {
  return new Date(date + 'T00:00:00').getDay();
}

/** Bloqueios ativos que ocorrem no dia da semana da data informada. */
export function blocksOnDate(blocks: FixedBlock[], date: string): FixedBlock[] {
  const wd = weekdayOf(date);
  return blocks
    .filter((b) => b.active && b.weekdays.includes(wd))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/**
 * Converte os bloqueios fixos do dia em "eventos" ocupados para reaproveitar os motores
 * existentes (carga do dia, conflitos, plano do dia e atenção) sem duplicar regras.
 */
export function blocksToBusyEvents(blocks: FixedBlock[], date: string): EventItem[] {
  return blocksOnDate(blocks, date).map((b) => ({
    id: `fixed:${b.id}`, title: `${b.title} (${FIXED_BLOCK_LABEL[b.kind].toLowerCase()})`, description: '',
    type: 'appointment', startDate: date, startTime: b.startTime, endTime: b.endTime, endDate: date,
    location: b.location, relatedSubjectId: b.subjectId, createdAt: b.createdAt, updatedAt: b.updatedAt,
  }));
}

/** Une eventos reais e bloqueios fixos do dia em uma única lista ocupada. */
export function withFixedBlocks(events: EventItem[], blocks: FixedBlock[], date: string): EventItem[] {
  return [...events, ...blocksToBusyEvents(blocks, date)];
}
