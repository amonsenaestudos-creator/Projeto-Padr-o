import { describe, expect, it } from 'vitest';
import { buildAttentionItems, evaluateDayLoad, expandRoutineDay, findConflicts, habitCompletionInWindow } from './routineEngine';
import type { AssignmentWithSteps, EventItem, HabitWithLogs, RoutineWithActivities, TaskWithSubtasks } from '@/types';

const routine = (over: Partial<RoutineWithActivities> = {}): RoutineWithActivities => ({
  id: 'r1', title: 'Rotina de estudo', description: '', daysOfWeek: [1, 2, 3, 4, 5], color: 'sage', active: true,
  createdAt: '', updatedAt: '',
  activities: [
    { id: 'a1', routineId: 'r1', title: 'Estudar', startTime: '08:00', endTime: '10:00', kind: 'study', notes: '', sortOrder: 0, createdAt: '', updatedAt: '' },
    { id: 'a2', routineId: 'r1', title: 'Almoço', startTime: '12:00', endTime: '13:00', kind: 'meal', notes: '', sortOrder: 1, createdAt: '', updatedAt: '' },
  ],
  ...over,
});

const event = (over: Partial<EventItem> = {}): EventItem => ({
  id: 'e1', title: 'Aula', description: '', type: 'class', startDate: '2026-06-10', startTime: '09:00', endDate: null,
  endTime: '11:00', location: '', relatedSubjectId: null, createdAt: '', updatedAt: '', ...over,
});
const task = (over: Partial<TaskWithSubtasks> = {}): TaskWithSubtasks => ({
  id: 't1', title: 'Tarefa', description: '', dueDate: '2026-06-10', dueTime: null, priority: 'high', category: 'study',
  status: 'pending', repeatRule: 'none', repeatDays: null, reminderMinutes: null, estimatedMinutes: null,
  projectId: null, preferredTime: null, availableDays: null, flexibility: 'flexible',
  originalDueDate: null, postponeCount: 0, completedAt: null,
  createdAt: '2026-06-10T00:00:00.000Z', updatedAt: '', subtasks: [], ...over,
});
const assignment = (over: Partial<AssignmentWithSteps> = {}): AssignmentWithSteps => ({
  id: 'w1', subjectId: null, title: 'Trabalho', description: '', teacherName: '', dueDate: '2026-06-12', priority: 'medium',
  status: 'not_started', notes: '', createdAt: '', updatedAt: '', steps: [], ...over,
});
const habit = (over: Partial<HabitWithLogs> = {}): HabitWithLogs => ({
  id: 'h1', name: 'Ler', category: 'personal', time: null, weekdays: null, frequency: 'daily', targetCount: 1,
  reminderEnabled: false, active: true, createdAt: '', updatedAt: '', logs: [], ...over,
});

// 2026-06-10 é uma quarta-feira
const wednesday = '2026-06-10';

describe('routineEngine', () => {
  it('expande a rotina apenas nos dias configurados e aplica adiamento', () => {
    const r = routine();
    expect(expandRoutineDay([r], wednesday)).toHaveLength(2);
    expect(expandRoutineDay([r], '2026-06-13')).toHaveLength(0); // sábado
    const logs = [{ id: 'l1', routineId: 'r1', activityId: 'a1', date: wednesday, status: 'postponed' as const, movedToTime: '10:00', createdAt: '', updatedAt: '' }];
    const occ = expandRoutineDay([r], wednesday, logs);
    const study = occ.find((o) => o.activity.id === 'a1')!;
    expect(study.effectiveStartMin).toBe(600);
    expect(study.effectiveEndMin).toBe(720);
  });

  it('ignora rotina pausada e atividade ignorada na carga', () => {
    const paused = routine({ id: 'r2', active: false });
    expect(expandRoutineDay([paused], wednesday)).toHaveLength(0);
    const skippedLogs = [{ id: 'l2', routineId: 'r1', activityId: 'a1', date: wednesday, status: 'skipped' as const, movedToTime: null, createdAt: '', updatedAt: '' }];
    const load = evaluateDayLoad({ date: wednesday, routines: [routine()], routineLogs: skippedLogs, events: [], dayStart: '06:00', sleepTime: '22:00' });
    expect(load.occurrences).toHaveLength(1); // só o almoço (60 min)
    expect(load.routineMinutes).toBe(60);
  });

  it('detecta conflito entre rotina e evento e calcula carga', () => {
    const load = evaluateDayLoad({ date: wednesday, routines: [routine()], events: [event()], dayStart: '06:00', sleepTime: '22:00' });
    expect(load.conflicts).toHaveLength(1);
    expect(load.conflicts[0]!.overlapStart).toBe(540);
    expect(load.conflicts[0]!.overlapEnd).toBe(600);
    // 08-10 (120) + 12-13 (60) + evento 09-11 (120) => união 08-11 (180) + 12-13 (60) = 240 de 960
    expect(load.plannedMinutes).toBe(240);
    expect(load.availableMinutes).toBe(960);
    expect(load.loadPct).toBe(25);
    expect(load.level).toBe('free');
  });

  it('marca dia sobrecarregado quando a ocupação passa de 100%', () => {
    const fullDay = routine({
      id: 'r3',
      activities: [{ id: 'a3', routineId: 'r3', title: 'Maratona', startTime: '06:00', endTime: '22:30', kind: 'study', notes: '', sortOrder: 0, createdAt: '', updatedAt: '' }],
    });
    const load = evaluateDayLoad({ date: wednesday, routines: [fullDay], events: [event({ startTime: '22:00', endTime: '22:30' })], dayStart: '06:00', sleepTime: '22:00' });
    expect(load.level).toBe('overloaded');
  });

  it('findConflicts não reporta faixas adjacentes', () => {
    expect(findConflicts([{ label: 'a', start: 60, end: 120, kind: 'routine' }, { label: 'b', start: 120, end: 180, kind: 'event' }])).toHaveLength(0);
    expect(findConflicts([{ label: 'a', start: 60, end: 120, kind: 'routine' }, { label: 'b', start: 110, end: 180, kind: 'event' }])).toHaveLength(1);
  });

  it('calcula adesão de hábito na janela', () => {
    const h = habit({ logs: [{ id: '1', habitId: 'h1', date: '2026-06-09', completed: true, notes: '', createdAt: '', updatedAt: '' }] });
    const stats = habitCompletionInWindow(h, '2026-06-04', wednesday);
    expect(stats.scheduled).toBe(7);
    expect(stats.done).toBe(1);
    expect(stats.pct).toBe(14);
  });

  it('monta itens de atenção reais: atraso, conflito, trabalho e hábito negligenciado', () => {
    const items = buildAttentionItems({
      today: wednesday,
      now: new Date(2026, 5, 10, 9, 30),
      tasks: [task({ id: 'late', title: 'Entregar resumo', dueDate: '2026-06-08' }), task({ id: 'today', title: 'Revisar', dueDate: wednesday, priority: 'urgent' })],
      assignments: [assignment({ dueDate: '2026-06-11' })],
      events: [event()],
      habits: [habit()],
      routines: [routine()],
      dayStart: '06:00',
      sleepTime: '22:00',
    });
    const ids = items.map((i) => i.id);
    expect(ids).toContain('conflict:routine:a1:event:e1');
    expect(ids).toContain('overdue:late');
    expect(ids).toContain('assignment:w1');
    expect(ids).toContain('habit:h1');
    expect(ids).toContain('today:today');
    // itens de alta severidade vêm primeiro
    expect(items[0]!.severity).toBe('high');
  });

  it('não inventa problemas quando o dia está tranquilo', () => {
    const items = buildAttentionItems({
      today: wednesday, now: new Date(2026, 5, 10, 6, 0), tasks: [], assignments: [], events: [], habits: [], routines: [],
      dayStart: '06:00', sleepTime: '22:00',
    });
    expect(items).toHaveLength(0);
  });
});
