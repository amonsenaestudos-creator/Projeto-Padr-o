import type { TaskWithSubtasks } from '@/types';
import { isPastDate, todayISO } from '@/utils/date';

export function isTaskOverdue(task: TaskWithSubtasks, today = todayISO()): boolean {
  if (!task.dueDate) return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  return isPastDate(task.dueDate, today);
}

export function isTaskDueToday(task: TaskWithSubtasks, today = todayISO()): boolean {
  return task.dueDate === today && task.status !== 'cancelled';
}

export function isTaskPending(task: TaskWithSubtasks): boolean {
  return task.status === 'pending' || task.status === 'in_progress' || task.status === 'postponed';
}

export function priorityWeight(priority: TaskWithSubtasks['priority']): number {
  switch (priority) {
    case 'urgent': return 4;
    case 'high': return 3;
    case 'medium': return 2;
    case 'low': return 1;
    default: return 0;
  }
}

export function sortTasksForDashboard(tasks: TaskWithSubtasks[], today = todayISO()): TaskWithSubtasks[] {
  return [...tasks].sort((a, b) => {
    const aOver = isTaskOverdue(a, today) ? 1 : 0;
    const bOver = isTaskOverdue(b, today) ? 1 : 0;
    if (aOver !== bOver) return bOver - aOver;
    const aToday = isTaskDueToday(a, today) ? 1 : 0;
    const bToday = isTaskDueToday(b, today) ? 1 : 0;
    if (aToday !== bToday) return bToday - aToday;
    if (priorityWeight(a.priority) !== priorityWeight(b.priority)) return priorityWeight(b.priority) - priorityWeight(a.priority);
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return (a.dueTime ?? '').localeCompare(b.dueTime ?? '');
  });
}

export function getDashboardTasks(tasks: TaskWithSubtasks[], today = todayISO()) {
  const overdue = tasks.filter((t) => isTaskOverdue(t, today));
  const todayTasks = tasks.filter((t) => isTaskDueToday(t, today));
  const pendingImportant = tasks.filter((t) => isTaskPending(t) && (t.priority === 'urgent' || t.priority === 'high'));
  const completedToday = tasks.filter((t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === today);

  const seen = new Set<string>();
  const priorities: TaskWithSubtasks[] = [];
  for (const t of sortTasksForDashboard([...overdue, ...todayTasks, ...pendingImportant], today)) {
    if (seen.has(t.id)) continue;
    if (!isTaskPending(t) && !isTaskDueToday(t, today)) continue;
    seen.add(t.id);
    priorities.push(t);
    if (priorities.length >= 6) break;
  }

  return {
    priorities,
    overdue,
    todayTasks,
    completedTodayCount: completedToday.length,
    pendingTodayCount: todayTasks.filter((t) => isTaskPending(t)).length,
    totalTodayCount: todayTasks.length,
  };
}
