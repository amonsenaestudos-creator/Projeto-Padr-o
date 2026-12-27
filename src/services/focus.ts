import { db } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';

/**
 * Sessões de foco (timer). Ficam no aparelho e entram no backup.
 * Não há promessa de bloquear apps nem de notificar com o app fechado.
 */

export interface FocusSession {
  id: string;
  minutes: number;
  startedAt: string;
  finishedAt: string;
  playlistId: string | null;
  note: string;
}

export interface FocusTotals { today: number; week: number; sessions: number }

const mapSession = (row: any): FocusSession => ({
  id: String(row.id),
  minutes: Number(row.minutes ?? 0),
  startedAt: String(row.started_at),
  finishedAt: String(row.finished_at),
  playlistId: row.playlist_id ? String(row.playlist_id) : null,
  note: String(row.note ?? ''),
});

export async function saveFocusSession(input: { minutes: number; startedAt: string; playlistId?: string | null; note?: string }): Promise<void> {
  const minutes = Math.round(input.minutes);
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('A sessão precisa ter pelo menos 1 minuto.');
  await db.run(
    'INSERT INTO focus_sessions (id, minutes, started_at, finished_at, playlist_id, note) VALUES (?, ?, ?, ?, ?, ?)',
    [createId(), Math.min(minutes, 600), input.startedAt, nowIso(), input.playlistId ?? null, (input.note ?? '').slice(0, 200)],
  );
}

export async function listFocusSessions(limit = 10): Promise<FocusSession[]> {
  const rows = await db.query<any>('SELECT * FROM focus_sessions ORDER BY finished_at DESC LIMIT ?', [limit]);
  return rows.map(mapSession);
}

/**
 * Segundos restantes até um prazo (timestamp em ms).
 * O contador é derivado do relógio, não de decrementos: se a aba dormir ou o
 * navegador atrasar o intervalo, o tempo mostrado continua correto.
 */
export function remainingFromDeadline(deadlineMs: number, nowMs: number): number {
  if (!Number.isFinite(deadlineMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

/** Minutos a registrar ao encerrar: tempo realmente decorrido, mínimo de 1 e no máximo o total. */
export function focusElapsedMinutes(totalSeconds: number, remainingSeconds: number): number {
  const total = Math.max(0, Math.round(totalSeconds));
  const remaining = Math.min(total, Math.max(0, Math.round(remainingSeconds)));
  return Math.max(1, Math.round((total - remaining) / 60));
}

export function summarizeFocus(sessions: FocusSession[], today = todayISO()): FocusTotals {
  const weekStart = new Date(`${today}T00:00:00`);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekIso = weekStart.toISOString().slice(0, 10);
  let todayMinutes = 0;
  let weekMinutes = 0;
  for (const session of sessions) {
    const date = session.finishedAt.slice(0, 10);
    if (date === today) todayMinutes += session.minutes;
    if (date >= weekIso) weekMinutes += session.minutes;
  }
  return { today: todayMinutes, week: weekMinutes, sessions: sessions.length };
}
