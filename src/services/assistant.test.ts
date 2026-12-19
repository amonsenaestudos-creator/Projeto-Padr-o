import { describe, expect, it } from 'vitest';
import type { TaskWithSubtasks } from '@/types';
import {
  answerQuestion, describeParsed, detectIntent, findTask, humanDate, parseTaskText,
  type AssistantSnapshot,
} from './assistant';

const TODAY = '2026-03-10'; // terça-feira

const task = (over: Partial<TaskWithSubtasks>): TaskWithSubtasks => ({
  id: over.id ?? 't1',
  title: over.title ?? 'Tarefa',
  description: '',
  dueDate: over.dueDate ?? TODAY,
  dueTime: over.dueTime ?? null,
  priority: over.priority ?? 'medium',
  category: over.category ?? 'personal',
  status: over.status ?? 'pending',
  repeatRule: 'none',
  repeatDays: null,
  reminderMinutes: null,
  estimatedMinutes: over.estimatedMinutes ?? null,
  projectId: null,
  preferredTime: null,
  availableDays: null,
  flexibility: 'flexible',
  originalDueDate: null,
  postponeCount: 0,
  completedAt: null,
  createdAt: TODAY,
  updatedAt: TODAY,
  subtasks: [],
  ...over,
});

const emptySnapshot: AssistantSnapshot = {
  tasks: [], events: [], subjects: [], assignments: [], habits: [], notes: [], projects: [],
  finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [], today: TODAY,
};

describe('parseTaskText', () => {
  it('entende título, data e hora', () => {
    const parsed = parseTaskText('estudar matemática amanhã às 15h', TODAY);
    expect(parsed.title).toBe('Estudar matemática');
    expect(parsed.dueDate).toBe('2026-03-11');
    expect(parsed.dueTime).toBe('15:00');
    expect(parsed.category).toBe('study');
    expect(describeParsed(parsed, TODAY)).toContain('11/03');
  });

  it('entende duração e categoria de casa', () => {
    const parsed = parseTaskText('lavar louça hoje por 20 min', TODAY);
    expect(parsed.title).toBe('Lavar louça');
    expect(parsed.dueDate).toBe(TODAY);
    expect(parsed.estimatedMinutes).toBe(20);
    expect(parsed.category).toBe('home');
  });

  it('entende "dia 25" e prioridade urgente', () => {
    const parsed = parseTaskText('prova de física dia 25 às 8h urgente', TODAY);
    expect(parsed.dueDate).toBe('2026-03-25');
    expect(parsed.dueTime).toBe('08:00');
    expect(parsed.priority).toBe('urgent');
  });

  it('entende dia da semana e data numérica', () => {
    expect(parseTaskText('pagar boleto sexta-feira 10:30', TODAY).dueDate).toBe('2026-03-13');
    expect(parseTaskText('reunião 25/12 às 14h', TODAY).dueDate).toBe('2026-12-25');
    expect(parseTaskText('reunião dia 25/12 às 14h', TODAY).dueDate).toBe('2026-12-25');
  });

  it('entende "depois de amanhã"', () => {
    expect(parseTaskText('comprar presente depois de amanhã', TODAY).dueDate).toBe('2026-03-12');
  });

  it('remove o comando e mantém o assunto', () => {
    const parsed = parseTaskText('adicionar resumo de biologia', TODAY);
    expect(parsed.title).toBe('Resumo de biologia');
    expect(parsed.dueDate).toBeNull();
  });

  it('nunca devolve título vazio', () => {
    expect(parseTaskText('amanhã', TODAY).title).toBe('Nova tarefa');
  });

  it('lê "3 da tarde" como 15h', () => {
    expect(parseTaskText('ligar para o dentista às 3 da tarde', TODAY).dueTime).toBe('15:00');
  });
});

describe('detectIntent', () => {
  it('separa ações de perguntas', () => {
    expect(detectIntent('adicionar pagar boleto amanhã')).toBe('create_task');
    expect(detectIntent('concluir lavar louça')).toBe('complete_task');
    expect(detectIntent('adiar resumo de biologia')).toBe('postpone_task');
  });

  it('reconhece os assuntos principais', () => {
    expect(detectIntent('o que tenho hoje?')).toBe('today');
    expect(detectIntent('e amanhã?')).toBe('tomorrow');
    expect(detectIntent('tarefas atrasadas')).toBe('overdue');
    expect(detectIntent('como estão minhas notas?')).toBe('grades');
    expect(detectIntent('quanto gastei este mês?')).toBe('finance');
    expect(detectIntent('oi')).toBe('greeting');
    expect(detectIntent('o que priorizar agora?')).toBe('priorities');
  });
});

describe('humanDate', () => {
  it('fala em hoje e amanhã', () => {
    expect(humanDate(TODAY, TODAY)).toBe('hoje');
    expect(humanDate('2026-03-11', TODAY)).toBe('amanhã');
  });
});

describe('findTask', () => {
  const tasks = [
    task({ id: 'a', title: 'Lavar louça' }),
    task({ id: 'b', title: 'Resumo de biologia', dueDate: '2026-03-12' }),
    task({ id: 'c', title: 'Lavar roupa', dueDate: '2026-03-13' }),
  ];

  it('acha pela palavra mais específica', () => {
    expect(findTask(tasks, 'resumo de biologia')?.id).toBe('b');
    expect(findTask(tasks, 'louça')?.id).toBe('a');
  });

  it('devolve null quando não há nada parecido', () => {
    expect(findTask(tasks, 'pintar a parede')).toBeNull();
  });
});

describe('answerQuestion', () => {
  it('lista atrasadas com o prazo', () => {
    const snapshot: AssistantSnapshot = {
      ...emptySnapshot,
      tasks: [
        task({ id: 'x', title: 'Entregar relatório', dueDate: '2026-03-08' }),
        task({ id: 'y', title: 'Comprar pão', dueDate: TODAY }),
      ],
    };
    const reply = answerQuestion('tarefas atrasadas', snapshot);
    expect(reply.intent).toBe('overdue');
    expect(reply.text).toContain('Entregar relatório');
    expect(reply.text).not.toContain('Comprar pão');
  });

  it('responde o dia de amanhã com eventos', () => {
    const snapshot: AssistantSnapshot = {
      ...emptySnapshot,
      events: [{
        id: 'e1', title: 'Aula de cálculo', description: '', type: 'class',
        startDate: '2026-03-11', startTime: '19:00', endDate: null, endTime: null,
        location: '', relatedSubjectId: null, createdAt: TODAY, updatedAt: TODAY,
      }],
    };
    const reply = answerQuestion('e amanhã?', snapshot);
    expect(reply.intent).toBe('tomorrow');
    expect(reply.text).toContain('Aula de cálculo');
  });

  it('sugere foco com motivo', () => {
    const snapshot: AssistantSnapshot = {
      ...emptySnapshot,
      tasks: [task({ id: 'z', title: 'Estudar para a prova', priority: 'high' })],
    };
    const reply = answerQuestion('o que priorizar agora?', snapshot);
    expect(reply.text).toContain('Estudar para a prova');
    expect(reply.text).toMatch(/para hoje|prioridade alta/);
  });

  it('não inventa dados quando está tudo vazio', () => {
    const reply = answerQuestion('quanto gastei?', emptySnapshot);
    expect(reply.text).toMatch(/Não há movimentações|Ainda não há movimentações/);
  });
});
