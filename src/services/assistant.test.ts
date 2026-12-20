import { describe, expect, it } from 'vitest';
import type { TaskWithSubtasks } from '@/types';
import {
  answerQuestion, describeParsed, detectIntent, findTask, humanDate, parseTaskText, planAssistantTurn, resolveTaskTarget,
  searchEverything, suggestionsFor, actionTarget, type AssistantSnapshot,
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

  it('lê horários com minutos, meio-dia e meia-noite', () => {
    expect(parseTaskText('revisar slides às 15h30', TODAY).dueTime).toBe('15:30');
    expect(parseTaskText('almoçar meio-dia', TODAY).dueTime).toBe('12:00');
    expect(parseTaskText('dormir meia-noite', TODAY).dueTime).toBe('00:00');
    expect(parseTaskText('estudar às 20:45', TODAY).dueTime).toBe('20:45');
  });

  it('ignora horários e datas impossíveis sem inventar prazo', () => {
    expect(parseTaskText('estudar às 25h', TODAY).dueTime).toBeNull();
    expect(parseTaskText('evento 31/02', TODAY).dueDate).toBeNull();
    expect(parseTaskText('evento 15/13/2026', TODAY).dueDate).toBeNull();
    expect(parseTaskText('reunião às 10:75', TODAY).dueTime).toBeNull();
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

  it('organiza o dia em sugestões com motivo, sem alterar nada', () => {
    const snapshot: AssistantSnapshot = {
      ...emptySnapshot,
      tasks: [
        task({ id: 'o', title: 'Entregar relatório', dueDate: '2026-03-08' }),
        task({ id: 'h', title: 'Estudar cálculo', dueTime: '18:00' }),
      ],
    };
    expect(detectIntent('organizar meu dia')).toBe('organize');
    expect(detectIntent('planejar')).toBe('organize');
    const reply = answerQuestion('me ajuda a organizar o dia?', snapshot);
    expect(reply.intent).toBe('organize');
    expect(reply.text).toContain('Entregar relatório');
    expect(reply.text).toContain('atrasada');
    expect(reply.text).toContain('Nada foi alterado');
    expect(snapshot.tasks[0]!.status).toBe('pending');
  });

  it('procura em notas, projetos e disciplinas quando não é uma tarefa', () => {
    const snapshot: AssistantSnapshot = {
      ...emptySnapshot,
      notes: [{ id: 'n1', title: 'Idéias de presente', content: 'sugestões para a vó', category: 'pessoal', tags: [], pinned: false, createdAt: TODAY, updatedAt: TODAY }],
      projects: [{
        id: 'p1', name: 'Horta em casa', description: '', status: 'active', color: '#000', icon: 'leaf',
        startDate: null, dueDate: null, createdAt: TODAY, updatedAt: TODAY, steps: [], tasks: [],
      } as unknown as AssistantSnapshot['projects'][number]],
    };
    const found = searchEverything('presente', snapshot);
    expect(found.some((item) => item.includes('Idéias de presente'))).toBe(true);
    const reply = answerQuestion('presente para a vó', snapshot);
    expect(reply.intent).toBe('unknown');
    expect(reply.text).toContain('Idéias de presente');
  });

  it('sugere organizar o dia quando há pendências', () => {
    const snapshot: AssistantSnapshot = { ...emptySnapshot, tasks: [task({ id: 'x', title: 'Lavar louça' })] };
    const chips = suggestionsFor(snapshot);
    expect(chips[0]).toBe('Organizar meu dia');
    expect(chips.length).toBeLessThanOrEqual(5);
    expect(suggestionsFor(emptySnapshot)).not.toContain('Organizar meu dia');
  });

  it('reconhece comandos de ação mesmo sem alvo (para pedir esclarecimento)', () => {
    expect(detectIntent('concluir')).toBe('complete_task');
    expect(detectIntent('adiar')).toBe('postpone_task');
    expect(detectIntent('adicionar')).toBe('create_task');
    expect(actionTarget('concluir lavar louça')).toBe('lavar louça');
    expect(actionTarget('adiar')).toBe('');
  });
});

describe('resolveTaskTarget — nomes semelhantes e ambiguidade', () => {
  const tasks = [
    task({ id: 'a', title: 'Lavar louça' }),
    task({ id: 'b', title: 'Lavar roupa', dueDate: '2026-03-13' }),
    task({ id: 'c', title: 'Resumo de biologia', dueDate: '2026-03-12' }),
    task({ id: 'd', title: 'Resumo de biologia', status: 'completed' }),
  ];

  it('acha pelo título exato ignorando acentos e maiúsculas', () => {
    const res = resolveTaskTarget(tasks, 'LAVAR LOUCA');
    expect(res.status).toBe('found');
    expect(res.task?.id).toBe('a');
  });

  it('não escolhe no chute quando duas tarefas pendentes combinam igualmente', () => {
    const res = resolveTaskTarget(tasks, 'lavar');
    expect(res.status).toBe('ambiguous');
    expect(res.task).toBeNull();
    expect(res.candidates.map((t) => t.id).sort()).toEqual(['a', 'b']);
  });

  it('desempata quando a consulta traz mais palavras específicas', () => {
    const res = resolveTaskTarget(tasks, 'lavar roupa');
    expect(res.status).toBe('found');
    expect(res.task?.id).toBe('b');
    expect(findTask(tasks, 'lavar')).toBeNull();
  });

  it('títulos idênticos pendentes também são ambíguos; concluídas não entram', () => {
    const dup = [task({ id: 'x', title: 'Pagar boleto' }), task({ id: 'y', title: 'Pagar boleto' })];
    const res = resolveTaskTarget(dup, 'pagar boleto');
    expect(res.status).toBe('ambiguous');
    expect(res.candidates).toHaveLength(2);
    expect(resolveTaskTarget(tasks, 'resumo de biologia')?.task?.id).toBe('c');
  });

  it('devolve not_found e empty_query corretamente', () => {
    expect(resolveTaskTarget(tasks, 'pintar parede').status).toBe('not_found');
    expect(resolveTaskTarget(tasks, '  ').status).toBe('empty_query');
  });
});

describe('planAssistantTurn — prévia, esclarecimento e segurança', () => {
  const tasks = [
    task({ id: 'a', title: 'Lavar louça' }),
    task({ id: 'b', title: 'Lavar roupa', dueDate: '2026-03-13' }),
    task({ id: 'c', title: 'Resumo de biologia', priority: 'high' }),
    task({ id: 'd', title: 'Pagar boleto', repeatRule: 'monthly' }),
  ];
  const snapshot: AssistantSnapshot = { ...emptySnapshot, tasks };

  it('mostra prévia de criação com data, hora, duração e categoria', () => {
    const plan = planAssistantTurn('adicionar estudar física amanhã às 15h por 40 min urgente', snapshot);
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.intent).toBe('create_task');
    expect(plan.parsed?.title).toBe('Estudar física');
    expect(plan.parsed?.dueDate).toBe('2026-03-11');
    expect(plan.parsed?.dueTime).toBe('15:00');
    expect(plan.parsed?.estimatedMinutes).toBe(40);
    expect(plan.preview).toContain('Criar a tarefa “Estudar física”');
    expect(plan.detail).toContain('11/03');
    expect(plan.detail).toContain('urgente');
    expect(snapshot.tasks).toHaveLength(4); // nada foi alterado
  });

  it('pede esclarecimento quando falta o alvo do comando', () => {
    const create = planAssistantTurn('adicionar', snapshot);
    expect(create.kind).toBe('clarify');
    const complete = planAssistantTurn('concluir', snapshot);
    expect(complete.kind).toBe('clarify');
    if (complete.kind === 'clarify') expect(complete.options.length).toBeGreaterThan(0);
  });

  it('pede esclarecimento em comando ambíguo em vez de alterar a tarefa errada', () => {
    const plan = planAssistantTurn('concluir lavar', snapshot);
    expect(plan.kind).toBe('clarify');
    if (plan.kind !== 'clarify') return;
    expect(plan.intent).toBe('complete_task');
    expect(plan.options.map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect(plan.message).toContain('Mais de uma tarefa');
  });

  it('confirma a tarefa certa quando o nome é específico e avisa recorrência', () => {
    const plan = planAssistantTurn('concluir pagar boleto', snapshot);
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.task?.id).toBe('d');
    expect(plan.preview).toContain('Pagar boleto');
    expect(plan.detail).toContain('recorrente');
  });

  it('mostra prévia de adiamento com a nova data', () => {
    const plan = planAssistantTurn('adiar resumo de biologia', snapshot);
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.intent).toBe('postpone_task');
    expect(plan.task?.id).toBe('c');
    expect(plan.preview).toContain('amanhã');
    expect(plan.preview).toContain('11/03/2026');
    expect(plan.detail).toContain('prioridade alta');
  });

  it('quando não acha a tarefa, lista as pendentes em vez de agir', () => {
    const plan = planAssistantTurn('concluir pintar parede', snapshot);
    expect(plan.kind).toBe('clarify');
    if (plan.kind !== 'clarify') return;
    expect(plan.message).toContain('Não achei “pintar parede”');
    expect(plan.options.length).toBeGreaterThan(0);
  });

  it('perguntas continuam sendo respondidas direto, sem confirmação', () => {
    const plan = planAssistantTurn('o que tenho hoje?', snapshot);
    expect(plan.kind).toBe('answer');
  });
});
