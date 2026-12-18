import { describe, expect, it } from 'vitest';
import { getDashboardTasks } from '@/services/priorities';
import type { TaskWithSubtasks } from '@/types';

function makeTask(partial: Partial<TaskWithSubtasks>): TaskWithSubtasks {
  return {
    id: partial.id ?? 't1',
    title: partial.title ?? 'Task',
    description: partial.description ?? '',
    dueDate: partial.dueDate ?? null,
    dueTime: partial.dueTime ?? null,
    priority: partial.priority ?? 'medium',
    category: partial.category ?? 'personal',
    status: partial.status ?? 'pending',
    repeatRule: partial.repeatRule ?? 'none',
    repeatDays: partial.repeatDays ?? null,
    reminderMinutes: partial.reminderMinutes ?? null,
    estimatedMinutes: partial.estimatedMinutes ?? null,
    projectId: partial.projectId ?? null,
    preferredTime: partial.preferredTime ?? null,
    availableDays: partial.availableDays ?? null,
    flexibility: partial.flexibility ?? 'flexible',
    originalDueDate: partial.originalDueDate ?? null,
    postponeCount: partial.postponeCount ?? 0,
    completedAt: partial.completedAt ?? null,
    createdAt: partial.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: partial.updatedAt ?? '2026-01-01T00:00:00.000Z',
    subtasks: partial.subtasks ?? [],
  };
}

describe('getDashboardTasks', () => {
  it('prioritizes overdue and today tasks', () => {
    const tasks = [
      makeTask({ id: 'a', title: 'Atrasada', dueDate: '2026-04-01', priority: 'medium' }),
      makeTask({ id: 'b', title: 'Hoje', dueDate: '2026-04-02', priority: 'high' }),
      makeTask({ id: 'c', title: 'Futura', dueDate: '2026-04-10', priority: 'urgent' }),
      makeTask({ id: 'd', title: 'Concluida', dueDate: '2026-04-01', status: 'completed', completedAt: '2026-04-02T10:00:00.000Z' }),
    ];

    const result = getDashboardTasks(tasks, '2026-04-02');
    expect(result.overdue.map((t) => t.id)).toEqual(['a']);
    expect(result.todayTasks.map((t) => t.id)).toEqual(['b']);
    expect(result.priorities[0]?.id).toBe('a'); // overdue comes first
    expect(result.priorities.some((t) => t.id === 'b')).toBe(true);
    expect(result.completedTodayCount).toBe(1);
  });
});
