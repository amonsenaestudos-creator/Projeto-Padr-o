import { Capacitor } from '@capacitor/core';
import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';

export interface AlarmRow {
  id: string;
  label: string;
  time: string;
  /** 0 = domingo ... 6 = sábado. null/[] = alarme único para a próxima ocorrência. */
  weekdays: number[] | null;
  /** Data única AAAA-MM-DD para alarme de uma data específica (ex.: 14/01 às 15h). */
  onDate: string | null;
  enabled: boolean;
  vibrate: boolean;
  snoozeMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface AlarmInput {
  label: string;
  time: string;
  weekdays: number[] | null;
  onDate?: string | null;
  enabled: boolean;
  vibrate: boolean;
  snoozeMinutes?: number;
}

export type ScheduleOutcome =
  | { status: 'scheduled'; count: number }
  | { status: 'disabled' }
  | { status: 'expired'; reason: string }
  | { status: 'unsupported'; reason: string }
  | { status: 'denied'; reason: string }
  | { status: 'error'; reason: string };

export const isNativeAlarmRuntime = (): boolean => Capacitor.isNativePlatform();

function mapAlarm(r: any): AlarmRow {
  let days: number[] | null = null;
  if (r.weekdays) {
    try {
      const parsed = JSON.parse(String(r.weekdays));
      if (Array.isArray(parsed)) days = parsed.map(Number).filter((n) => n >= 0 && n <= 6);
    } catch { days = null; }
  }
  return {
    id: String(r.id), label: String(r.label), time: String(r.time).slice(0, 5),
    weekdays: r.on_date ? null : (days && days.length > 0 ? days : null),
    onDate: r.on_date ? String(r.on_date).slice(0, 10) : null,
    enabled: Number(r.enabled) === 1, vibrate: Number(r.vibrate) === 1, snoozeMinutes: Number(r.snooze_minutes ?? 10),
    createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}

async function plugin(): Promise<any> {
  const mod = await import('@capacitor/local-notifications');
  return (mod as any).LocalNotifications;
}

/** Hash estável (FNV-1a 31 bits) para o id numérico exigido pelo plugin. */
export function notificationId(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 2147483000 + 1;
}

function idsForAlarm(id: string): number[] {
  return [notificationId(`alarm:${id}:once`), ...[0, 1, 2, 3, 4, 5, 6].map((d) => notificationId(`alarm:${id}:${d}`))];
}

async function ensureNativePermission(): Promise<boolean> {
  const ln = await plugin();
  let perm = await ln.checkPermissions();
  if (perm.display !== 'granted') perm = await ln.requestPermissions();
  if (perm.display !== 'granted') return false;
  try {
    await ln.createChannel({
      id: 'alarms', name: 'Alarmes e lembretes', description: 'Alarmes do ORBE',
      importance: 5, vibration: true,
    });
  } catch { /* canal já existe ou não se aplica */ }
  return true;
}

function nextOccurrence(time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const at = new Date();
  at.setSeconds(0, 0);
  at.setHours(h || 0, m || 0, 0, 0);
  if (at.getTime() <= Date.now()) at.setDate(at.getDate() + 1);
  return at;
}

/** Data/hora local de um alarme de data única, ou null se a data/hora for inválida. */
export function alarmDateTime(onDate: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(onDate) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [y, mo, d] = onDate.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const at = new Date(y!, (mo ?? 1) - 1, d!, h ?? 0, mi ?? 0, 0, 0);
  if (Number.isNaN(at.getTime())) return null;
  // Rejeita datas que "rolam" (ex.: 2026-02-31 vira março).
  if (at.getFullYear() !== y || at.getMonth() !== (mo ?? 1) - 1 || at.getDate() !== d) return null;
  return at;
}

/**
 * Valida um alarme de data única. Devolve a mensagem de erro ou null.
 * A data precisa ser hoje (ainda não passou do horário) ou futura.
 */
export function validateAlarmOnDate(onDate: string, time: string, now: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(onDate)) return 'Escolha a data do alarme.';
  const at = alarmDateTime(onDate, time);
  if (!at) return 'Data ou horário inválido.';
  if (at.getTime() <= now.getTime()) return 'Escolha uma data e um horário no futuro.';
  return null;
}

/** Próxima data/hora em que o alarme deve disparar (para exibição), ou null se a data única já passou. */
export function nextTriggerFor(alarm: Pick<AlarmRow, 'time' | 'weekdays' | 'onDate'>, now: Date = new Date()): Date | null {
  if (alarm.onDate) {
    const at = alarmDateTime(alarm.onDate, alarm.time);
    return at && at.getTime() > now.getTime() ? at : null;
  }
  if (alarm.weekdays && alarm.weekdays.length > 0) {
    for (let offset = 0; offset < 8; offset += 1) {
      const candidate = new Date(now);
      candidate.setDate(now.getDate() + offset);
      const [h, m] = alarm.time.split(':').map(Number);
      candidate.setHours(h || 0, m || 0, 0, 0);
      if (alarm.weekdays.includes(candidate.getDay()) && candidate.getTime() > now.getTime()) return candidate;
    }
    return null;
  }
  const once = alarmDateTime(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, alarm.time);
  if (!once) return null;
  if (once.getTime() <= now.getTime()) once.setDate(once.getDate() + 1);
  return once;
}

export async function cancelAlarmSchedule(id: string): Promise<void> {
  if (!isNativeAlarmRuntime()) return;
  try {
    const ln = await plugin();
    await ln.cancel({ notifications: idsForAlarm(id).map((n) => ({ id: n })) });
  } catch { /* sem notificações agendadas */ }
}

/**
 * Agenda de verdade apenas no Android nativo via @capacitor/local-notifications.
 * No navegador (PC) nada é simulado: retorna "unsupported".
 */
export async function scheduleAlarm(alarm: AlarmRow): Promise<ScheduleOutcome> {
  if (!alarm.enabled) {
    await cancelAlarmSchedule(alarm.id);
    return { status: 'disabled' };
  }
  if (!isNativeAlarmRuntime()) {
    return { status: 'unsupported', reason: 'Agendamento real disponível apenas no app Android. No navegador o alarme fica salvo, mas não dispara.' };
  }
  if (!/^\d{2}:\d{2}$/.test(alarm.time)) return { status: 'error', reason: 'Horário inválido.' };
  try {
    const granted = await ensureNativePermission();
    if (!granted) return { status: 'denied', reason: 'Permissão de notificações negada. Ative nas configurações do Android.' };
    const ln = await plugin();
    await cancelAlarmSchedule(alarm.id);
    const [hour, minute] = alarm.time.split(':').map(Number);
    const base = {
      title: 'ORBE',
      body: `Alarme: ${alarm.label}`,
      channelId: 'alarms',
      autoCancel: true,
      extra: { alarmId: alarm.id },
    };
    if (alarm.onDate) {
      const at = alarmDateTime(alarm.onDate, alarm.time);
      if (!at) return { status: 'error', reason: 'Data ou horário inválido.' };
      if (at.getTime() <= Date.now()) return { status: 'expired', reason: `A data deste alarme (${alarm.onDate}) já passou. Edite para escolher outra.` };
      await ln.schedule({ notifications: [{ ...base, id: notificationId(`alarm:${alarm.id}:once`), schedule: { at, allowWhileIdle: true } }] });
      return { status: 'scheduled', count: 1 };
    }
    const notifications = alarm.weekdays && alarm.weekdays.length > 0
      ? alarm.weekdays.map((day) => ({
          ...base,
          id: notificationId(`alarm:${alarm.id}:${day}`),
          // Weekday do plugin: 1 = domingo ... 7 = sábado
          schedule: { on: { weekday: day + 1, hour, minute }, repeats: true, allowWhileIdle: true },
        }))
      : [{
          ...base,
          id: notificationId(`alarm:${alarm.id}:once`),
          schedule: { at: nextOccurrence(alarm.time), allowWhileIdle: true },
        }];
    await ln.schedule({ notifications });
    return { status: 'scheduled', count: notifications.length };
  } catch (err) {
    return { status: 'error', reason: err instanceof Error ? err.message : 'Falha ao agendar no Android.' };
  }
}

export async function sendTestNotification(): Promise<ScheduleOutcome> {
  if (!isNativeAlarmRuntime()) {
    return { status: 'unsupported', reason: 'Notificação de teste só funciona no app Android instalado.' };
  }
  try {
    const granted = await ensureNativePermission();
    if (!granted) return { status: 'denied', reason: 'Permissão de notificações negada.' };
    const ln = await plugin();
    await ln.schedule({
      notifications: [{
        id: notificationId('alarm:test'), title: 'ORBE',
        body: 'Notificação de teste: os alarmes nativos estão funcionando neste aparelho.',
        channelId: 'alarms', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
      }],
    });
    return { status: 'scheduled', count: 1 };
  } catch (err) {
    return { status: 'error', reason: err instanceof Error ? err.message : 'Falha ao enviar teste.' };
  }
}

export async function requestAlarmPermissions(): Promise<boolean> {
  if (!isNativeAlarmRuntime()) return false;
  try { return await ensureNativePermission(); } catch { return false; }
}

export async function listAlarms(): Promise<AlarmRow[]> {
  const rows = await db.query<any>('SELECT * FROM alarms ORDER BY time ASC, created_at ASC');
  return rows.map(mapAlarm);
}

export async function createAlarm(input: AlarmInput): Promise<AlarmRow> {
  const id = createId();
  const ts = nowIso();
  const onDate = normalizeOnDate(input.onDate);
  const weekdays = onDate ? null : (input.weekdays && input.weekdays.length ? JSON.stringify(input.weekdays) : null);
  await db.run(
    `INSERT INTO alarms (id, label, time, weekdays, on_date, enabled, vibrate, sound, snooze_minutes, next_trigger_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'default', ?, NULL, ?, ?)`,
    [id, input.label.trim(), input.time, weekdays, onDate,
     input.enabled ? 1 : 0, input.vibrate ? 1 : 0, input.snoozeMinutes ?? 10, ts, ts],
  );
  const rows = await db.query<any>('SELECT * FROM alarms WHERE id = ? LIMIT 1', [id]);
  return mapAlarm(rows[0]);
}

export async function updateAlarmRow(id: string, input: AlarmInput): Promise<AlarmRow> {
  const ts = nowIso();
  const onDate = normalizeOnDate(input.onDate);
  const weekdays = onDate ? null : (input.weekdays && input.weekdays.length ? JSON.stringify(input.weekdays) : null);
  await db.run(
    `UPDATE alarms SET label = ?, time = ?, weekdays = ?, on_date = ?, enabled = ?, vibrate = ?, snooze_minutes = ?, updated_at = ? WHERE id = ?`,
    [input.label.trim(), input.time, weekdays, onDate,
     input.enabled ? 1 : 0, input.vibrate ? 1 : 0, input.snoozeMinutes ?? 10, ts, id],
  );
  const rows = await db.query<any>('SELECT * FROM alarms WHERE id = ? LIMIT 1', [id]);
  return mapAlarm(rows[0]);
}

function normalizeOnDate(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Data do alarme inválida. Use AAAA-MM-DD.');
  return value;
}

export async function deleteAlarmRow(id: string): Promise<void> {
  await cancelAlarmSchedule(id);
  await db.run('DELETE FROM alarms WHERE id = ?', [id]);
}
