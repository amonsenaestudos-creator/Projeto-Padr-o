import { describe, expect, it } from 'vitest';
import type { Assignment, TaskWithSubtasks } from '@/types';
import type { AssistantSnapshot } from './assistant';
import { buildOrganizerBrief } from './organizer';

const TODAY = '2026-03-10';

const task = (over: Partial<TaskWithSubtasks>): TaskWithSubtasks => ({
  id: over.id ?? 't1', title: over.title ?? 'Tarefa', description: '',
  dueDate: over.dueDate === undefined ? TODAY : over.dueDate, dueTime: over.dueTime ?? null,
  priority: over.priority ?? 'medium', category: 'personal', status: over.status ?? 'pending',
  repeatRule: 'none', repeatDays: null, reminderMinutes: null, estimatedMinutes: over.estimatedMinutes ?? null,
  projectId: null, preferredTime: null, availableDays: null, flexibility: 'flexible', originalDueDate: null,
  postponeCount: 0, completedAt: null, createdAt: TODAY, updatedAt: TODAY, subtasks: [],
  ...over,
});

const assignment = (over: Partial<Assignment>): Assignment => ({
  id: over.id ?? 'a1', title: over.title ?? 'Trabalho', description: '', subjectId: null,
  dueDate: over.dueDate === undefined ? TODAY : over.dueDate, status: over.status ?? 'not_started',
  priority: over.priority ?? 'medium', createdAt: TODAY, updatedAt: TODAY,
  ...over,
} as Assignment);

const snapshot = (over: Partial<AssistantSnapshot>): AssistantSnapshot => ({
  tasks: [], events: [], subjects: [], assignments: [], habits: [], notes: [], projects: [],
  finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [], today: TODAY,
  ...over,
});

describe('buildOrganizerBrief', () => {
  it('sem dados devolve um resumo tranquilo e nenhuma sugestão', () => {
    const brief = buildOrganizerBrief(snapshot({}));
    expect(brief.suggestions).toEqual([]);
    expect(brief.headline).toContain('Nada urgente');
    expect(brief.counts.pending).toBe(0);
  });

  it('coloca atrasadas primeiro, com motivo e frase de ação', () => {
    const brief = buildOrganizerBrief(snapshot({
      tasks: [
        task({ id: 'hoje', title: 'Comprar pão' }),
        task({ id: 'atras', title: 'Entregar relatório', dueDate: '2026-03-07' }),
      ],
    }));
    expect(brief.headline).toContain('atrasada');
    expect(brief.counts.overdue).toBe(1);
    expect(brief.counts.today).toBe(1);
    expect(brief.suggestions[0]).toMatchObject({ id: 'overdue:atras', kind: 'task', tone: 'danger' });
    expect(brief.suggestions[0]!.ask).toBe('concluir Entregar relatório');
    expect(brief.suggestions[0]!.reason).toContain('07/03');
  });

  it('destaca entregas próximas e ignora concluídas e distantes', () => {
    const brief = buildOrganizerBrief(snapshot({
      assignments: [
        assignment({ id: 'perto', title: 'Resumo de química', dueDate: '2026-03-12' }),
        assignment({ id: 'longe', title: 'Trabalho final', dueDate: '2026-04-20' }),
        assignment({ id: 'feito', title: 'Já entregue', dueDate: TODAY, status: 'delivered' }),
      ],
    }));
    expect(brief.counts.assignmentsSoon).toBe(1);
    expect(brief.headline).toContain('1 entrega');
    expect(brief.suggestions.map((s) => s.title)).toEqual(['Resumo de química']);
  });

  it('sugere tarefa sem prazo só quando há espaço e não altera o snapshot', () => {
    const tasks = [task({ id: 'solta', title: 'Arrumar gaveta', dueDate: null })];
    const snap = snapshot({ tasks });
    const brief = buildOrganizerBrief(snap);
    expect(brief.suggestions[0]).toMatchObject({ id: 'undated:solta', kind: 'focus' });
    expect(brief.suggestions[0]!.ask).toBeUndefined();
    expect(snap.tasks).toHaveLength(1);
    expect(snap.tasks[0]!.dueDate).toBeNull();
  });

  it('limita a cinco sugestões', () => {
    const brief = buildOrganizerBrief(snapshot({
      tasks: [
        task({ id: 'o1', title: 'A', dueDate: '2026-03-01' }),
        task({ id: 'o2', title: 'B', dueDate: '2026-03-02' }),
        task({ id: 'o3', title: 'C', dueDate: '2026-03-03' }),
        task({ id: 't1', title: 'D' }),
        task({ id: 't2', title: 'E' }),
        task({ id: 't3', title: 'F' }),
      ],
    }));
    expect(brief.suggestions.length).toBeLessThanOrEqual(5);
    expect(brief.counts.overdue).toBe(3);
  });

  it('aponta conflito de horário entre compromissos de hoje com o intervalo sobreposto', () => {
    const events = [
      { id: 'e1', title: 'Aula de inglês', startDate: TODAY, startTime: '14:00', endTime: '15:30', endDate: null },
      { id: 'e2', title: 'Consulta médica', startDate: TODAY, startTime: '15:00', endTime: '16:00', endDate: null },
    ] as unknown as AssistantSnapshot['events'];
    const brief = buildOrganizerBrief(snapshot({ events }));
    expect(brief.counts.conflicts).toBe(1);
    expect(brief.headline).toContain('conflito');
    expect(brief.suggestions[0]).toMatchObject({ kind: 'focus', tone: 'danger', to: '/agenda' });
    expect(brief.suggestions[0]!.title).toContain('Aula de inglês');
    expect(brief.suggestions[0]!.title).toContain('Consulta médica');
    expect(brief.suggestions[0]!.reason).toContain('15:00');
    expect(brief.suggestions[0]!.reason).toContain('15:30');
  });

  it('avisa sobrecarga quando compromissos e estimativas passam de 75% de 16h, sem alterar dados', () => {
    const events = [
      { id: 'e1', title: 'Bloco da manhã', startDate: TODAY, startTime: '08:00', endTime: '13:00', endDate: null },
    ] as unknown as AssistantSnapshot['events'];
    const tasks = [
      task({ id: 't1', title: 'Projeto grande', estimatedMinutes: 240 }),
      task({ id: 't2', title: 'Outro projeto', estimatedMinutes: 240 }),
    ];
    const snap = snapshot({ events, tasks });
    const brief = buildOrganizerBrief(snap);
    expect(brief.overloaded).toBe(true);
    expect(brief.counts.plannedMinutes).toBe(780);
    expect(brief.headline).toContain('Hoje já soma');
    expect(brief.suggestions.some((s) => s.id === 'overload')).toBe(true);
    expect(snap.tasks[0]!.status).toBe('pending');
  });

  it('não acusa conflito nem sobrecarga em um dia tranquilo', () => {
    const events = [{ id: 'e1', title: 'Aula', startDate: TODAY, startTime: '08:00', endTime: '09:00', endDate: null }] as unknown as AssistantSnapshot['events'];
    const brief = buildOrganizerBrief(snapshot({ events, tasks: [task({ id: 't1', estimatedMinutes: 30 })] }));
    expect(brief.counts.conflicts).toBe(0);
    expect(brief.overloaded).toBe(false);
    expect(brief.suggestions.some((s) => s.id === 'overload')).toBe(false);
  });
});
