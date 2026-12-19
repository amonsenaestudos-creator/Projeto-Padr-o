import { describe, expect, it } from 'vitest';
import type { RoutineWithActivities, TaskWithSubtasks } from '@/types';
import {
  findStaleRecurringTasks,
  findStaleRoutineActivities,
  nextOccurrenceAfter,
  nextOccurrenceDate,
  parseRepeatDays,
  formatRepeat,
} from './recurrence';

function task(partial: Partial<TaskWithSubtasks>): TaskWithSubtasks {
  return {
    id: 't1', title: 'Teste', description: '', dueDate: '2026-03-10', dueTime: null, priority: 'medium', category: 'personal',
    status: 'pending', repeatRule: 'none', repeatDays: null, reminderMinutes: null, estimatedMinutes: null, projectId: null,
    preferredTime: null, availableDays: null, flexibility: 'flexible', originalDueDate: null, postponeCount: 0, completedAt: null,
    createdAt: '', updatedAt: '', subtasks: [], ...partial,
  };
}

describe('recorrência de tarefas', () => {
  it('calcula a próxima ocorrência por regra', () => {
    expect(nextOccurrenceDate({ repeatRule: 'none', repeatDays: null }, '2026-03-10')).toBeNull();
    expect(nextOccurrenceDate({ repeatRule: 'daily', repeatDays: null }, '2026-03-10')).toBe('2026-03-11');
    // 2026-03-13 é sexta-feira -> próximo dia útil é segunda 2026-03-16
    expect(nextOccurrenceDate({ repeatRule: 'weekdays', repeatDays: null }, '2026-03-13')).toBe('2026-03-16');
    // semanal sem dias marcados: +7 dias
    expect(nextOccurrenceDate({ repeatRule: 'weekly', repeatDays: null }, '2026-03-10')).toBe('2026-03-17');
    // semanal com dias: de terça (2026-03-10) para quinta (2026-03-12)
    expect(nextOccurrenceDate({ repeatRule: 'weekly', repeatDays: '[2,4]' }, '2026-03-10')).toBe('2026-03-12');
    // custom: todos os dias marcados exceto a terça atual -> quarta
    expect(nextOccurrenceDate({ repeatRule: 'custom', repeatDays: '[1,2,3,4,5]' }, '2026-03-10')).toBe('2026-03-11');
    // mensal: 31 de janeiro -> 28 de fevereiro (ano não bissexto)
    expect(nextOccurrenceDate({ repeatRule: 'monthly', repeatDays: null }, '2026-01-31')).toBe('2026-02-28');
  });

  it('pula ocorrências antigas até ficar depois da referência', () => {
    const next = nextOccurrenceAfter({ repeatRule: 'daily', repeatDays: null }, '2026-03-01', '2026-03-10');
    expect(next).toBe('2026-03-11');
  });

  it('identifica apenas recorrentes pendentes muito depois do horário', () => {
    const now = new Date('2026-03-10T12:00:00');
    const tasks = [
      task({ id: 'daily', repeatRule: 'daily', dueDate: '2026-03-10', dueTime: '07:00' }),
      task({ id: 'recente', repeatRule: 'daily', dueDate: '2026-03-10', dueTime: '11:00' }),
      task({ id: 'comum', repeatRule: 'none', dueDate: '2026-03-10', dueTime: '06:00' }),
      task({ id: 'concluida', repeatRule: 'daily', dueDate: '2026-03-10', dueTime: '06:00', status: 'completed' }),
      task({ id: 'semHora', repeatRule: 'daily', dueDate: '2026-03-09', dueTime: null }),
    ];
    const stale = findStaleRecurringTasks(tasks, now, 180, '2026-03-10');
    expect(stale.map((s) => s.task.id).sort()).toEqual(['daily', 'semHora']);
    expect(stale.find((s) => s.task.id === 'daily')?.nextDue).toBe('2026-03-11');
    expect(stale.find((s) => s.task.id === 'semHora')?.nextDue).toBe('2026-03-11');
  });

  it('lê dias de recorrência em JSON ou lista e formata o rótulo', () => {
    expect(parseRepeatDays('[5,1,1,9]')).toEqual([1, 5]);
    expect(parseRepeatDays([3, 0])).toEqual([0, 3]);
    expect(parseRepeatDays('inválido')).toEqual([]);
    expect(formatRepeat({ repeatRule: 'weekly', repeatDays: '[1,3]' })).toBe('Seg, Qua');
    expect(formatRepeat({ repeatRule: 'daily', repeatDays: null })).toBe('Todos os dias');
  });
});

describe('rotinas recorrentes', () => {
  const routine: RoutineWithActivities = {
    id: 'r1', title: 'Rotina', description: '', daysOfWeek: [2], color: 'sage', active: true, createdAt: '', updatedAt: '',
    activities: [
      { id: 'a1', routineId: 'r1', title: 'Estudar', startTime: '08:00', endTime: '09:00', kind: 'study', notes: '', sortOrder: 0, createdAt: '', updatedAt: '' },
      { id: 'a2', routineId: 'r1', title: 'Treinar', startTime: '17:00', endTime: '18:00', kind: 'exercise', notes: '', sortOrder: 1, createdAt: '', updatedAt: '' },
    ],
  };

  it('marca atividades de hoje já encerradas há muito tempo e sem registro', () => {
    // 2026-03-10 é terça-feira (dia 2)
    const now = new Date('2026-03-10T14:00:00');
    const stale = findStaleRoutineActivities([routine], [], now, 180, '2026-03-10');
    expect(stale.map((s) => s.activityId)).toEqual(['a1']);
    // Se já foi registrada, não repete
    const logged = findStaleRoutineActivities([routine], ['a1'], now, 180, '2026-03-10');
    expect(logged).toEqual([]);
    // Outro dia da semana: rotina não ocorre
    const otherDay = findStaleRoutineActivities([routine], [], now, 180, '2026-03-11');
    expect(otherDay).toEqual([]);
    // Rotina inativa não conta
    const inactive = findStaleRoutineActivities([{ ...routine, active: false }], [], now, 180, '2026-03-10');
    expect(inactive).toEqual([]);
  });
});
