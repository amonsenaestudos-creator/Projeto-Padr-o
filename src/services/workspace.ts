import type { EventItem, HabitWithLogs, TaskWithSubtasks } from '@/types';
import { todayISO } from '@/utils/date';
import { isScheduledOn } from './habits';
import { isTaskOverdue, isTaskPending } from './priorities';
import { addDaysISO } from './smartPlanner';

/**
 * Painel de trabalho (Workspace desktop).
 *
 * Funcoes puras usadas pelo painel lateral e testaveis sem banco:
 * - preferencia de abrir/fechar guardada em `settings.workspace_panel` ('1' | '0');
 * - pulso do dia calculado apenas com dados reais das lojas (tarefas, agenda, habitos).
 */

export const WORKSPACE_PANEL_KEY = 'workspace_panel';

export function isWorkspacePanelOpen(raw: string | null | undefined): boolean {
  return raw === '1';
}

/** Valor a gravar em `settings` ao alternar o painel. */
export function nextWorkspacePanelValue(raw: string | null | undefined): '1' | '0' {
  return isWorkspacePanelOpen(raw) ? '0' : '1';
}

export interface DayPulse {
  /** Tarefas pendentes com prazo para hoje. */
  todayTasks: number;
  /** Tarefas pendentes com prazo antes de hoje. */
  overdue: number;
  /** Compromissos que comecam hoje. */
  eventsToday: number;
  /** Compromissos dos proximos 7 dias (sem contar hoje). */
  eventsNext: number;
  /** Habitos ativos programados para hoje. */
  habitsDue: number;
  /** Habitos programados para hoje ja marcados como feitos. */
  habitsDone: number;
}

export function summarizeDayPulse(input: {
  tasks: TaskWithSubtasks[];
  events: EventItem[];
  habits: HabitWithLogs[];
  today?: string;
}): DayPulse {
  const today = input.today ?? todayISO();
  const weekAhead = addDaysISO(today, 7);
  const pending = input.tasks.filter(isTaskPending);
  const dueHabits = input.habits.filter((habit) => habit.active && isScheduledOn(habit, today));
  return {
    todayTasks: pending.filter((task) => task.dueDate === today).length,
    overdue: pending.filter((task) => isTaskOverdue(task, today)).length,
    eventsToday: input.events.filter((event) => event.startDate === today).length,
    eventsNext: input.events.filter((event) => event.startDate > today && event.startDate <= weekAhead).length,
    habitsDue: dueHabits.length,
    habitsDone: dueHabits.filter((habit) => habit.logs.some((log) => log.completed && log.date === today)).length,
  };
}
