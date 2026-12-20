import { describe, expect, it } from 'vitest';
import type { Assignment, EventItem, HabitWithLogs, TaskWithSubtasks } from '@/types';
import { badgeLabel, buildNotifications } from './notifications';

const TODAY = '2026-03-10';

const task = (over: Partial<TaskWithSubtasks>): TaskWithSubtasks => ({
  id: over.id ?? 't', title: over.title ?? 'Tarefa', description: '', dueDate: over.dueDate ?? TODAY, dueTime: over.dueTime ?? null,
  priority: 'medium', category: 'personal', status: 'pending', repeatRule: 'none', repeatDays: null, reminderMinutes: null,
  estimatedMinutes: null, projectId: null, preferredTime: null, availableDays: null, flexibility: 'flexible',
  originalDueDate: null, postponeCount: 0, completedAt: null, createdAt: TODAY, updatedAt: TODAY, subtasks: [], ...over,
});

const habit = (over: Partial<HabitWithLogs>): HabitWithLogs => ({
  id: 'h', name: 'Água', description: '', frequency: 'daily', targetPerWeek: 7, active: true, color: '', icon: '',
  createdAt: TODAY, updatedAt: TODAY, logs: [], ...over,
} as HabitWithLogs);

const event = (over: Partial<EventItem>): EventItem => ({
  id: 'e', title: 'Aula', description: '', type: 'class', startDate: TODAY, startTime: '19:00',
  endDate: null, endTime: null, location: '', relatedSubjectId: null, createdAt: TODAY, updatedAt: TODAY, ...over,
});

const assignment = (over: Partial<Assignment>): Assignment => ({
  id: 'a', title: 'Relatório', description: '', subjectId: null, dueDate: TODAY, priority: 'medium', status: 'pending',
  createdAt: TODAY, updatedAt: TODAY, ...over,
} as Assignment);

describe('central de avisos', () => {
  it('não inventa avisos quando está tudo vazio', () => {
    expect(buildNotifications({ tasks: [], events: [], habits: [], assignments: [], today: TODAY })).toEqual([]);
  });

  it('destaca atrasadas antes de tudo', () => {
    const list = buildNotifications({
      tasks: [task({ id: '1', title: 'Entregar relatório', dueDate: '2026-03-08' }), task({ id: '2', title: 'Ler capítulo' })],
      events: [event({})], habits: [], assignments: [], today: TODAY,
    });
    expect(list[0]?.id).toBe('overdue');
    expect(list[0]?.body).toContain('Entregar relatório');
    expect(list[0]?.tone).toBe('danger');
  });

  it('mostra a próxima tarefa de hoje com horário', () => {
    const list = buildNotifications({
      tasks: [task({ id: '1', title: 'Prova de cálculo', dueTime: '14:00' })],
      events: [], habits: [], assignments: [], today: TODAY,
    });
    expect(list.find((item) => item.id === 'today-tasks')?.body).toContain('14:00');
  });

  it('conta hábitos pendentes e ignora os feitos', () => {
    const list = buildNotifications({
      tasks: [], events: [], assignments: [],
      habits: [
        habit({ id: 'h1', logs: [{ id: 'l1', habitId: 'h1', date: TODAY, completed: true, createdAt: TODAY }] as HabitWithLogs['logs'] }),
        habit({ id: 'h2' }),
      ],
      today: TODAY,
    });
    expect(list.find((item) => item.id === 'habits-today')?.title).toBe('Hábitos: 1/2');
  });

  it('avisa entrega nos próximos dias', () => {
    const list = buildNotifications({
      tasks: [], events: [], habits: [],
      assignments: [assignment({ dueDate: '2026-03-12' })],
      today: TODAY,
    });
    expect(list.some((item) => item.kind === 'assignment')).toBe(true);
  });

  it('formata o badge', () => {
    expect(badgeLabel(0)).toBe('');
    expect(badgeLabel(3)).toBe('3');
    expect(badgeLabel(12)).toBe('9+');
  });
});
