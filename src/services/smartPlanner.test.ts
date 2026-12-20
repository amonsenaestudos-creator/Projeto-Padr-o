import { describe, expect, it } from 'vitest';
import { generateSmartPlan, clockLabel, parseClock } from './smartPlanner';
import type { TaskWithSubtasks, EventItem, AssignmentWithSteps, HabitWithLogs } from '@/types';

const baseTask = (over: Partial<TaskWithSubtasks>): TaskWithSubtasks => ({
  id: 't', title: 'Tarefa', description: '', dueDate: null, dueTime: null, priority: 'medium', category: 'personal',
  status: 'pending', repeatRule: 'none', repeatDays: null, reminderMinutes: null, estimatedMinutes: null,
  projectId: null, preferredTime: null, availableDays: null, flexibility: 'flexible',
  originalDueDate: null, postponeCount: 0, completedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', subtasks: [], ...over,
});

const event = (over: Partial<EventItem>): EventItem => ({
  id: 'e', title: 'Aula', description: '', type: 'class', startDate: '2026-06-10', startTime: '08:00', endDate: null,
  endTime: '09:00', location: '', relatedSubjectId: null, createdAt: '', updatedAt: '', ...over,
});

const assignment = (over: Partial<AssignmentWithSteps>): AssignmentWithSteps => ({
  id: 'a', subjectId: null, title: 'Trabalho', description: '', teacherName: '', dueDate: '2026-06-12', priority: 'medium',
  status: 'not_started', notes: '', createdAt: '', updatedAt: '', steps: [], ...over,
});

const habit = (over: Partial<HabitWithLogs>): HabitWithLogs => ({
  id: 'h', name: 'Ler', category: 'personal', time: null, weekdays: null, frequency: 'daily', targetCount: 1,
  reminderEnabled: false, active: true, createdAt: '', updatedAt: '', logs: [], ...over,
});

const now = new Date(2026, 5, 10, 8, 2); // 10/06/2026 08:02

describe('smartPlanner', () => {
  it('converte horários corretamente', () => {
    expect(parseClock('06:30', 0)).toBe(390);
    expect(parseClock(null, 360)).toBe(360);
    expect(clockLabel(390)).toBe('06:30');
  });

  it('coloca a tarefa atrasada antes da tarefa de hoje e respeita evento ocupado', () => {
    const tasks = [
      baseTask({ id: 'hoje', title: 'Tarefa de hoje', dueDate: '2026-06-10', priority: 'medium' }),
      baseTask({ id: 'atrasada', title: 'Tarefa atrasada', dueDate: '2026-06-08', priority: 'low' }),
    ];
    const result = generateSmartPlan({
      today: '2026-06-10', now, dayStart: '08:00', sleepTime: '22:00',
      tasks, events: [event({})], assignments: [], habits: [],
    });
    expect(result.blocks[0]?.title).toBe('Tarefa atrasada');
    expect(result.blocks[0]?.startTime).toBe('09:00'); // logo após a aula 08:00–09:00
    expect(result.blocks[1]?.title).toBe('Tarefa de hoje');
  });

  it('sugere a próxima etapa de um trabalho com prazo próximo', () => {
    const result = generateSmartPlan({
      today: '2026-06-10', now, dayStart: '08:00', sleepTime: '22:00',
      tasks: [],
      events: [],
      assignments: [assignment({ steps: [{ id: 's1', assignmentId: 'a', title: 'Pesquisar', completed: true, sortOrder: 0, createdAt: '', updatedAt: '' }, { id: 's2', assignmentId: 'a', title: 'Escrever introdução', completed: false, sortOrder: 1, createdAt: '', updatedAt: '' }] })],
      habits: [],
    });
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0]?.kind).toBe('assignment');
    expect(result.blocks[0]?.detail).toContain('Escrever introdução');
  });

  it('não sugere nada quando o dia já acabou', () => {
    const result = generateSmartPlan({
      today: '2026-06-10', now: new Date(2026, 5, 10, 23, 0), dayStart: '06:00', sleepTime: '22:30',
      tasks: [baseTask({ dueDate: '2026-06-09' })], events: [], assignments: [], habits: [],
    });
    expect(result.blocks).toHaveLength(0);
    expect(result.availableMinutes).toBe(0);
    expect(result.overflowMinutes).toBeGreaterThan(0); // demanda pendente maior que 0 min livres
  });

  it('calcula demanda x tempo livre e acusa sobrecarga sem estourar o plano', () => {
    const tasks = Array.from({ length: 6 }, (_, i) => baseTask({
      id: `p${i}`, title: `Tarefa pesada ${i}`, dueDate: '2026-06-10', priority: 'high', estimatedMinutes: 60,
    }));
    const result = generateSmartPlan({
      today: '2026-06-10', now: new Date(2026, 5, 10, 20, 0), dayStart: '06:00', sleepTime: '22:00',
      tasks, events: [], assignments: [], habits: [],
    });
    // 20:00 → 22:00 = 120 min livres, demanda 360 min.
    expect(result.availableMinutes).toBe(120);
    expect(result.demandMinutes).toBe(360);
    expect(result.overflowMinutes).toBe(240);
    const plannedMinutes = result.blocks.reduce((sum, b) => sum + (parseClock(b.endTime, 0) - parseClock(b.startTime, 0)), 0);
    expect(plannedMinutes).toBeLessThanOrEqual(result.availableMinutes);
  });

  it('não acusa sobrecarga quando a demanda cabe no tempo livre', () => {
    const result = generateSmartPlan({
      today: '2026-06-10', now: new Date(2026, 5, 10, 9, 0), dayStart: '06:00', sleepTime: '22:00',
      tasks: [baseTask({ id: 'unica', dueDate: '2026-06-10', priority: 'medium', estimatedMinutes: 30 })],
      events: [], assignments: [], habits: [],
    });
    expect(result.demandMinutes).toBe(30);
    expect(result.availableMinutes).toBeGreaterThan(600);
    expect(result.overflowMinutes).toBe(0);
  });
});
