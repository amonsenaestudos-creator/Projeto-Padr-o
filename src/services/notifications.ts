import type { Assignment, EventItem, HabitWithLogs, TaskWithSubtasks } from '@/types';
import { isAssignmentDone } from './assignments';
import { isScheduledOn } from './habits';
import { isTaskOverdue, isTaskPending } from './priorities';
import { addDaysISO } from './smartPlanner';
import { formatDateBR, todayISO } from '@/utils/date';

/**
 * Central de avisos do app (não é push).
 *
 * Tudo é calculado a partir dos dados locais no momento em que a central abre:
 * não há servidor, fila nem notificação inventada. O que não existe, não aparece.
 */

export type NotificationKind = 'task' | 'habit' | 'event' | 'assignment' | 'alarm';
export type NotificationTone = 'danger' | 'warn' | 'info' | 'ok';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  to: string;
  tone: NotificationTone;
  /** Chave para ordenar (menor = mais urgente). */
  weight: number;
}

export interface NotificationInput {
  tasks: TaskWithSubtasks[];
  events: EventItem[];
  habits: HabitWithLogs[];
  assignments: Assignment[];
  today?: string;
}

function minutesOf(time: string | null): number | null {
  if (!time) return null;
  const [h, m] = time.slice(0, 5).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Monta a lista de avisos reais, do mais urgente para o menos. */
export function buildNotifications(input: NotificationInput): AppNotification[] {
  const today = input.today ?? todayISO();
  const out: AppNotification[] = [];

  const pending = input.tasks.filter(isTaskPending);
  const overdue = pending.filter((task) => isTaskOverdue(task, today));
  if (overdue.length > 0) {
    out.push({
      id: 'overdue',
      kind: 'task',
      title: `${overdue.length} tarefa${overdue.length > 1 ? 's' : ''} atrasada${overdue.length > 1 ? 's' : ''}`,
      body: overdue.slice(0, 2).map((task) => task.title).join(' · ') + (overdue.length > 2 ? ` · +${overdue.length - 2}` : ''),
      to: '/tarefas',
      tone: 'danger',
      weight: 0,
    });
  }

  const todayPending = pending.filter((task) => task.dueDate === today);
  if (todayPending.length > 0) {
    const withTime = todayPending
      .filter((task) => task.dueTime)
      .sort((a, b) => (a.dueTime ?? '').localeCompare(b.dueTime ?? ''));
    out.push({
      id: 'today-tasks',
      kind: 'task',
      title: `${todayPending.length} tarefa${todayPending.length > 1 ? 's' : ''} para hoje`,
      body: withTime.length > 0
        ? `Próxima: ${withTime[0]!.title} às ${withTime[0]!.dueTime!.slice(0, 5)}`
        : todayPending.slice(0, 2).map((task) => task.title).join(' · '),
      to: '/tarefas',
      tone: 'warn',
      weight: 10,
    });
  }

  const activeHabits = input.habits.filter((habit) => habit.active && isScheduledOn(habit, today));
  const doneHabits = activeHabits.filter((habit) => habit.logs.some((log) => log.completed && log.date === today));
  if (activeHabits.length > 0 && doneHabits.length < activeHabits.length) {
    out.push({
      id: 'habits-today',
      kind: 'habit',
      title: `Hábitos: ${doneHabits.length}/${activeHabits.length}`,
      body: `Faltam ${activeHabits.length - doneHabits.length}. Um de cada vez, sem cobrança.`,
      to: '/habitos',
      tone: 'info',
      weight: 20,
    });
  }

  const todayEvents = input.events
    .filter((event) => event.startDate === today)
    .sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99'));
  if (todayEvents.length > 0) {
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const next = todayEvents.find((event) => {
      const start = minutesOf(event.startTime);
      return start === null || start >= nowMin;
    }) ?? todayEvents[0]!;
    out.push({
      id: 'event-today',
      kind: 'event',
      title: next.startTime ? `${next.title} às ${next.startTime.slice(0, 5)}` : next.title,
      body: next.location ? `Hoje · ${next.location}` : 'Compromisso de hoje',
      to: '/agenda',
      tone: 'info',
      weight: 25,
    });
  }

  const soon = input.assignments
    .filter((assignment) => !isAssignmentDone(assignment))
    .filter((assignment) => assignment.dueDate && assignment.dueDate >= today && assignment.dueDate <= addDaysISO(today, 3))
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  if (soon.length > 0) {
    const first = soon[0]!;
    out.push({
      id: 'assignment-soon',
      kind: 'assignment',
      title: 'Entrega próxima',
      body: `${first.title}${first.dueDate ? ` — ${formatDateBR(first.dueDate)}` : ''}${soon.length > 1 ? ` (+${soon.length - 1})` : ''}`,
      to: '/trabalhos',
      tone: 'warn',
      weight: 15,
    });
  }

  return out.sort((a, b) => a.weight - b.weight);
}

/** Texto do badge: mostra no máximo 9+. */
export function badgeLabel(count: number): string {
  if (count <= 0) return '';
  return count > 9 ? '9+' : String(count);
}
