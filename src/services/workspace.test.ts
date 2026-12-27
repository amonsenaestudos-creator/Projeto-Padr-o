import { describe, expect, it } from 'vitest';
import type { EventItem, HabitWithLogs, TaskWithSubtasks } from '@/types';
import { isWorkspacePanelOpen, nextWorkspacePanelValue, summarizeDayPulse } from './workspace';

function task(partial: Partial<TaskWithSubtasks>): TaskWithSubtasks {
  return {
    id: Math.random().toString(36).slice(2), title: 'Tarefa', description: '', dueDate: null, dueTime: null,
    priority: 'medium', category: 'personal', status: 'pending', repeatRule: 'none', repeatDays: null,
    reminderMinutes: null, estimatedMinutes: null, projectId: null, preferredTime: null, availableDays: null,
    flexibility: 'flexible', originalDueDate: null, postponeCount: 0, createdAt: '', updatedAt: '', subtasks: [],
    ...partial,
  } as TaskWithSubtasks;
}

function event(partial: Partial<EventItem>): EventItem {
  return {
    id: Math.random().toString(36).slice(2), title: 'Evento', type: 'appointment', startDate: '2026-12-27',
    startTime: null, endTime: null, endDate: null, location: '', description: '', relatedSubjectId: null,
    createdAt: '', updatedAt: '', ...partial,
  } as EventItem;
}

function habit(partial: Partial<HabitWithLogs>): HabitWithLogs {
  return {
    id: Math.random().toString(36).slice(2), name: 'Hábito', category: '', time: null, weekdays: null,
    frequency: 'daily', targetCount: 1, reminderEnabled: false, active: true, createdAt: '', updatedAt: '',
    logs: [], ...partial,
  };
}

describe('preferência do painel de trabalho', () => {
  it('só considera aberto quando o valor salvo é "1"', () => {
    expect(isWorkspacePanelOpen('1')).toBe(true);
    expect(isWorkspacePanelOpen('0')).toBe(false);
    expect(isWorkspacePanelOpen(undefined)).toBe(false);
    expect(isWorkspacePanelOpen('true')).toBe(false);
    expect(isWorkspacePanelOpen('')).toBe(false);
  });

  it('alterna entre "1" e "0"', () => {
    expect(nextWorkspacePanelValue(undefined)).toBe('1');
    expect(nextWorkspacePanelValue('0')).toBe('1');
    expect(nextWorkspacePanelValue('1')).toBe('0');
  });
});

describe('pulso do dia do painel de trabalho', () => {
  const today = '2026-12-27'; // domingo

  it('conta tarefas de hoje e atrasadas apenas entre as pendentes', () => {
    const tasks = [
      task({ dueDate: today, status: 'pending' }),
      task({ dueDate: today, status: 'in_progress' }),
      task({ dueDate: today, status: 'completed' }),
      task({ dueDate: '2026-12-20', status: 'pending' }),
      task({ dueDate: '2026-12-20', status: 'postponed' }),
      task({ dueDate: '2026-12-20', status: 'cancelled' }),
      task({ dueDate: '2027-01-05', status: 'pending' }),
      task({ dueDate: null, status: 'pending' }),
    ];
    const pulse = summarizeDayPulse({ tasks, events: [], habits: [], today });
    expect(pulse.todayTasks).toBe(2);
    expect(pulse.overdue).toBe(2);
  });

  it('conta compromissos de hoje e dos próximos 7 dias', () => {
    const events = [
      event({ startDate: '2026-12-26' }),
      event({ startDate: today }),
      event({ startDate: today }),
      event({ startDate: '2027-01-03' }), // exatamente 7 dias depois: entra
      event({ startDate: '2027-01-04' }), // 8 dias depois: fica fora
    ];
    const pulse = summarizeDayPulse({ tasks: [], events, habits: [], today });
    expect(pulse.eventsToday).toBe(2);
    expect(pulse.eventsNext).toBe(1);
  });

  it('conta hábitos ativos programados para hoje e os concluídos', () => {
    const habits = [
      habit({ logs: [{ id: 'l1', habitId: 'h1', date: today, completed: true, notes: '', createdAt: '', updatedAt: '' }] }),
      habit({ logs: [{ id: 'l2', habitId: 'h2', date: today, completed: false, notes: '', createdAt: '', updatedAt: '' }] }),
      habit({ active: false, logs: [{ id: 'l3', habitId: 'h3', date: today, completed: true, notes: '', createdAt: '', updatedAt: '' }] }),
      // 2026-12-27 é domingo (0): hábito só de segunda-feira não é cobrado hoje.
      habit({ frequency: 'weekly', weekdays: [1] }),
      // Log de ontem não conta como feito hoje.
      habit({ logs: [{ id: 'l4', habitId: 'h5', date: '2026-12-26', completed: true, notes: '', createdAt: '', updatedAt: '' }] }),
    ];
    const pulse = summarizeDayPulse({ tasks: [], events: [], habits, today });
    expect(pulse.habitsDue).toBe(3);
    expect(pulse.habitsDone).toBe(1);
  });

  it('devolve zeros quando não há dados', () => {
    expect(summarizeDayPulse({ tasks: [], events: [], habits: [], today })).toEqual({
      todayTasks: 0, overdue: 0, eventsToday: 0, eventsNext: 0, habitsDue: 0, habitsDone: 0,
    });
  });
});
