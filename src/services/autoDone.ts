import { db } from '@/database/database';
import { autoCompleteStaleRecurringTasks } from './tasks';
import { autoCompleteStaleRoutines } from './routines';
import { DEFAULT_AUTO_DONE_MINUTES } from './recurrence';
import { nowIso } from '@/utils/date';

export interface AutoDoneResult {
  enabled: boolean;
  graceMinutes: number;
  tasks: number;
  routines: number;
}

async function readSetting(key: string): Promise<string | null> {
  try {
    const rows = await db.query<{ value: string }>('SELECT value FROM settings WHERE key = ? LIMIT 1', [key]);
    return rows[0]?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * Rotina de manutenção determinística: conclui tarefas recorrentes e atividades de rotina
 * que passaram do horário há mais que o limite configurado. Nunca altera tarefas comuns.
 */
export async function runAutoDone(now: Date = new Date()): Promise<AutoDoneResult> {
  const enabledRaw = await readSetting('auto_done_enabled');
  const graceRaw = await readSetting('auto_done_after_minutes');
  const enabled = enabledRaw !== 'false';
  const parsed = Number(graceRaw);
  const graceMinutes = Number.isFinite(parsed) && parsed >= 0 ? Math.min(1440, Math.round(parsed)) : DEFAULT_AUTO_DONE_MINUTES;
  if (!enabled) return { enabled: false, graceMinutes, tasks: 0, routines: 0 };
  const [tasks, routines] = await Promise.all([
    autoCompleteStaleRecurringTasks(now, graceMinutes),
    autoCompleteStaleRoutines(now, graceMinutes),
  ]);
  if (tasks > 0 || routines > 0) {
    await db.run(
      `INSERT INTO activity_log (id, entity, entity_id, action, summary, created_at) VALUES (?, 'system', NULL, 'auto_done', ?, ?)`,
      [`auto-${now.getTime()}`, `Conclusão automática: ${tasks} tarefa(s) recorrente(s) e ${routines} atividade(s) de rotina após ${graceMinutes} min do horário.`, nowIso()],
    ).catch(() => undefined);
  }
  return { enabled, graceMinutes, tasks, routines };
}
