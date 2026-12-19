import { describe, expect, it } from 'vitest';
import { areasNeedingAttention, computeAreaBalance, type BalanceInput } from './balance';
import type { HabitWithLogs, TaskWithSubtasks } from '@/types';

const TODAY = '2026-12-19'; // sábado

function task(over: Partial<TaskWithSubtasks>): TaskWithSubtasks {
  return {
    id: 't1', title: 'Tarefa', description: '', dueDate: null, dueTime: null, priority: 'medium', category: 'personal',
    status: 'completed', repeatRule: 'none', repeatDays: null, reminderMinutes: null, estimatedMinutes: null, projectId: null,
    preferredTime: null, availableDays: null, flexibility: 'flexible', originalDueDate: null, postponeCount: 0,
    completedAt: '2026-12-18T10:00:00.000Z', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-18T10:00:00.000Z',
    subtasks: [], ...over,
  };
}

function habit(over: Partial<HabitWithLogs>): HabitWithLogs {
  return {
    id: 'h1', name: 'Hábito', category: 'personal', time: null, weekdays: null, frequency: 'daily', targetCount: 1,
    reminderEnabled: false, active: true, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    logs: [], ...over,
  };
}

const base: BalanceInput = { today: TODAY, tasks: [], habits: [], assignments: [], projects: [] };

describe('balance — áreas negligenciadas', () => {
  it('marca como em dia a área usada há dois dias', () => {
    const [estudos] = computeAreaBalance({ ...base, tasks: [task({ category: 'school', completedAt: '2026-12-17T09:00:00.000Z' })] });
    expect(estudos!.status).toBe('ok');
    expect(estudos!.daysSince).toBe(2);
  });

  it('marca atenção entre 3 e 6 dias e negligência a partir de 7', () => {
    const areas = computeAreaBalance({
      ...base,
      tasks: [
        task({ id: 'a', category: 'workout', completedAt: '2026-12-15T09:00:00.000Z' }),
        task({ id: 'b', category: 'home', completedAt: '2026-12-10T09:00:00.000Z' }),
      ],
    });
    const treino = areas.find((a) => a.id === 'treino')!;
    const casa = areas.find((a) => a.id === 'casa')!;
    expect(treino.status).toBe('atencao');
    expect(casa.status).toBe('negligenciada');
  });

  it('conta hábitos concluídos como sinal de autocuidado', () => {
    const areas = computeAreaBalance({
      ...base,
      habits: [habit({ logs: [{ id: 'l1', habitId: 'h1', date: '2026-12-19', completed: true, notes: '', createdAt: '', updatedAt: '' }] })],
    });
    const autocuidado = areas.find((a) => a.id === 'autocuidado')!;
    expect(autocuidado.status).toBe('ok');
    expect(autocuidado.hits7).toBe(1);
  });

  it('área sem nenhum registro fica como "sem-dados" e não entra na lista de atenção', () => {
    const areas = computeAreaBalance(base);
    expect(areas.every((a) => a.status === 'sem-dados')).toBe(true);
    expect(areasNeedingAttention(areas)).toHaveLength(0);
  });

  it('ordena as áreas negligenciadas antes das que só pedem atenção', () => {
    const areas = computeAreaBalance({
      ...base,
      tasks: [
        task({ id: 'a', category: 'study', completedAt: '2026-12-16T09:00:00.000Z' }),
        task({ id: 'b', category: 'workout', completedAt: '2026-12-01T09:00:00.000Z' }),
      ],
    });
    const attention = areasNeedingAttention(areas);
    expect(attention[0]!.status).toBe('negligenciada');
    expect(attention.map((a) => a.id)).toContain('estudos');
  });
});
