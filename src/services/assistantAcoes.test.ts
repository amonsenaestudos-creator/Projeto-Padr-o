import { describe, expect, it } from 'vitest';
import type { Assignment, EventItem, HabitWithLogs, Note, ProjectWithDetails, TaskWithSubtasks } from '@/types';
import type { FinanceTx } from '@/services/life';
import {
  detectIntent, formatBRL, parseFinanceText, planAssistantTurn, resolveNavigation, resolveNamed, splitNoteDraft, splitPostponeDate, suggestionsFor,
  type AssistantSnapshot,
} from './assistant';

const TODAY = '2026-03-10'; // terça-feira

const task = (over: Partial<TaskWithSubtasks> = {}): TaskWithSubtasks => ({
  id: over.id ?? 't1', title: over.title ?? 'Tarefa', description: '', dueDate: over.dueDate ?? TODAY,
  dueTime: over.dueTime ?? null, priority: over.priority ?? 'medium', category: over.category ?? 'personal',
  status: over.status ?? 'pending', repeatRule: 'none', repeatDays: null, reminderMinutes: null,
  estimatedMinutes: null, projectId: null, preferredTime: null, availableDays: null, flexibility: 'flexible',
  originalDueDate: null, postponeCount: 0, completedAt: null, createdAt: TODAY, updatedAt: TODAY, subtasks: [], ...over,
});

const note = (over: Partial<Note> = {}): Note => ({
  id: over.id ?? 'n1', title: over.title ?? 'Nota', content: over.content ?? '', category: 'personal',
  tags: [], pinned: false, createdAt: TODAY, updatedAt: TODAY, ...over,
});

const event = (over: Partial<EventItem> = {}): EventItem => ({
  id: over.id ?? 'e1', title: over.title ?? 'Compromisso', description: '', type: over.type ?? 'appointment',
  startDate: over.startDate ?? TODAY, startTime: over.startTime ?? null, endDate: null, endTime: null, location: '',
  relatedSubjectId: null, createdAt: TODAY, updatedAt: TODAY, ...over,
});

const habit = (over: Partial<HabitWithLogs> = {}): HabitWithLogs => ({
  id: over.id ?? 'h1', name: over.name ?? 'Academia', category: 'workout', time: null, weekdays: null,
  frequency: 'daily', targetCount: 1, reminderEnabled: false, active: true, createdAt: TODAY, updatedAt: TODAY,
  logs: over.logs ?? [], ...over,
});

const assignment = (over: Partial<Assignment> = {}): Assignment => ({
  id: over.id ?? 'a1', subjectId: null, title: over.title ?? 'Trabalho', description: '', teacherName: '',
  dueDate: over.dueDate ?? TODAY, priority: over.priority ?? 'medium', status: over.status ?? 'not_started',
  notes: '', createdAt: TODAY, updatedAt: TODAY, ...over,
});

const project = (over: Partial<ProjectWithDetails> = {}): ProjectWithDetails => ({
  id: over.id ?? 'p1', name: over.name ?? 'Projeto', description: '', objective: '', status: over.status ?? 'active',
  dueDate: over.dueDate ?? null, color: '#888', createdAt: TODAY, updatedAt: TODAY, steps: [], notes: [], ...over,
});

const tx = (over: Partial<FinanceTx> = {}): FinanceTx => ({
  id: over.id ?? 'f1', type: over.type ?? 'expense', amount: over.amount ?? 20, category: over.category ?? 'outros',
  description: over.description ?? 'Lançamento', date: over.date ?? TODAY, method: 'dinheiro', notes: '',
  createdAt: TODAY, ...over,
});

const snapshot = (over: Partial<AssistantSnapshot> = {}): AssistantSnapshot => ({
  tasks: [], events: [], subjects: [], assignments: [], habits: [], notes: [], projects: [],
  finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [], today: TODAY, ...over,
});

describe('detectIntent — ações ampliadas', () => {
  it('reconhece as novas ações sem confundir com as antigas', () => {
    expect(detectIntent('agendar dentista amanhã às 10h')).toBe('create_event');
    expect(detectIntent('criar nota ideias de presente: caneca')).toBe('create_note');
    expect(detectIntent('novo projeto horta em casa')).toBe('create_project');
    expect(detectIntent('novo trabalho resumo de história para sexta')).toBe('create_assignment');
    expect(detectIntent('gastei 25 reais com lanche')).toBe('create_finance');
    expect(detectIntent('recebi 100 reais de mesada')).toBe('create_finance');
    expect(detectIntent('excluir tarefa lavar louça')).toBe('delete_task');
    expect(detectIntent('excluir a anotação viagem')).toBe('delete_note');
    expect(detectIntent('cancelar evento dentista')).toBe('delete_event');
    expect(detectIntent('marquei academia')).toBe('toggle_habit');
    expect(detectIntent('abrir anotações')).toBe('navigate');
    expect(detectIntent('ativar tema escuro')).toBe('theme');
    expect(detectIntent('modo claro')).toBe('theme');
    expect(detectIntent('ativar modo foco')).toBe('focus');
    expect(detectIntent('sair do modo foco')).toBe('focus');
    expect(detectIntent('resumo do dia')).toBe('overview');
  });

  it('preserva as intenções antigas e perguntas', () => {
    expect(detectIntent('e amanhã?')).toBe('tomorrow');
    expect(detectIntent('organizar meu dia')).toBe('organize');
    expect(detectIntent('planejar')).toBe('organize');
    expect(detectIntent('anotar comprar pão')).toBe('create_task');
    expect(detectIntent('lembrar de pagar conta')).toBe('create_task');
    expect(detectIntent('o que tenho hoje?')).toBe('today');
    expect(detectIntent('qual meu saldo?')).toBe('finance');
    expect(detectIntent('quanto gastei este mês?')).toBe('finance');
    expect(detectIntent('como estão minhas notas?')).toBe('grades');
    expect(detectIntent('oi, tudo bem?')).toBe('greeting');
  });
});

describe('parseFinanceText', () => {
  it('entende gasto com valor, categoria, descrição e data', () => {
    const draft = parseFinanceText('gastei 25 reais com lanche ontem', TODAY)!;
    expect(draft).toMatchObject({ type: 'expense', amount: 25, category: 'alimentacao', date: '2026-03-09', method: 'dinheiro' });
    expect(draft.description.toLowerCase()).toContain('lanche');
    expect(formatBRL(draft.amount)).toContain('25,00');
  });

  it('entende receita, pix e R$', () => {
    const income = parseFinanceText('recebi R$ 100,00 de mesada via pix', TODAY)!;
    expect(income).toMatchObject({ type: 'income', amount: 100, category: 'mesada', method: 'pix', date: TODAY });
    const ticket = parseFinanceText('paguei 30 reais de ônibus hoje no débito', TODAY)!;
    expect(ticket).toMatchObject({ type: 'expense', amount: 30, category: 'transporte', method: 'debito', date: TODAY });
  });

  it('escolhe o valor em reais e não o primeiro número solto', () => {
    expect(parseFinanceText('comprei 2 ingressos por 50 reais', TODAY)!.amount).toBe(50);
  });

  it('devolve null quando não há valor ou não é lançamento', () => {
    expect(parseFinanceText('gastei com lanche', TODAY)).toBeNull();
    expect(parseFinanceText('estudar matemática amanhã', TODAY)).toBeNull();
  });
});

describe('planAssistantTurn — novas ações sempre com prévia ou esclarecimento', () => {
  it('agenda compromisso com data e hora, sem alterar nada', () => {
    const plan = planAssistantTurn('agendar prova de física sexta às 8h', snapshot());
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.intent).toBe('create_event');
    expect(plan.eventDraft).toMatchObject({ title: 'Prova de física', startDate: '2026-03-13', startTime: '08:00', type: 'exam' });
    expect(plan.preview).toContain('Prova de física');
  });

  it('pede o dia quando o compromisso não tem data', () => {
    const plan = planAssistantTurn('agendar dentista', snapshot());
    expect(plan.kind).toBe('clarify');
    if (plan.kind === 'clarify') expect(plan.message).toMatch(/Para qual dia/);
  });

  it('cria anotação separando título e conteúdo', () => {
    const plan = planAssistantTurn('criar nota ideias de presente: caneca, livro, fone', snapshot());
    expect(plan.kind).toBe('confirm');
    if (plan.kind !== 'confirm') return;
    expect(plan.intent).toBe('create_note');
    expect(plan.noteDraft).toMatchObject({ title: 'ideias de presente', content: 'caneca, livro, fone', category: 'personal' });
  });

  it('cria projeto e trabalho com prazo', () => {
    const proj = planAssistantTurn('novo projeto app de receitas até sexta', snapshot());
    expect(proj.kind === 'confirm' && proj.projectDraft).toMatchObject({ name: 'App de receitas', dueDate: '2026-03-13' });

    const work = planAssistantTurn('novo trabalho maquete de geografia para dia 24', snapshot());
    expect(work.kind === 'confirm' && work.assignmentDraft).toMatchObject({ title: 'Maquete de geografia', dueDate: '2026-03-24' });
  });

  it('registra gasto e receita e pergunta o valor quando falta', () => {
    const expense = planAssistantTurn('gastei 25 reais com lanche', snapshot());
    expect(expense.kind === 'confirm' && expense.financeDraft).toMatchObject({ type: 'expense', amount: 25, category: 'alimentacao' });
    expect(expense.kind === 'confirm' && expense.detail).toContain('Alimentação');

    const income = planAssistantTurn('recebi 100 reais de mesada', snapshot());
    expect(income.kind === 'confirm' && income.financeDraft).toMatchObject({ type: 'income', amount: 100, category: 'mesada' });

    const missing = planAssistantTurn('gastei com lanche', snapshot());
    expect(missing.kind).toBe('clarify');
    if (missing.kind === 'clarify') expect(missing.message).toMatch(/Qual foi o valor/);
  });

  it('marca hábito, pede esclarecimento em ambiguidade e não altera quando já feito', () => {
    const habits = [
      habit({ id: 'h1', name: 'Academia' }),
      habit({ id: 'h2', name: 'Ler 10 páginas' }),
      habit({ id: 'h3', name: 'Academia em casa', active: false }),
    ];
    const ok = planAssistantTurn('marquei academia', snapshot({ habits }));
    expect(ok.kind).toBe('confirm');
    if (ok.kind === 'confirm') expect(ok.habit?.id).toBe('h1');

    const done = planAssistantTurn('marquei academia', snapshot({ habits: [habit({ id: 'h1', name: 'Academia', logs: [{ id: 'l1', habitId: 'h1', date: TODAY, completed: true, notes: '', createdAt: TODAY, updatedAt: TODAY }] })] }));
    expect(done.kind).toBe('answer');

    const missing = planAssistantTurn('marquei natação', snapshot({ habits }));
    expect(missing.kind).toBe('clarify');
    if (missing.kind === 'clarify') expect(missing.options.map((o) => o.title)).toEqual(['Academia', 'Ler 10 páginas']);

    const ambiguous = planAssistantTurn('marquei academia', snapshot({ habits: [habit({ id: 'h1', name: 'Academia cedo' }), habit({ id: 'h2', name: 'Academia à noite' })] }));
    expect(ambiguous.kind).toBe('clarify');
    if (ambiguous.kind === 'clarify') expect(ambiguous.options.map((o) => o.followUp)).toEqual(['marquei Academia cedo', 'marquei Academia à noite']);
  });

  it('exclui tarefa, anotação e compromisso com opções que reenviam a ação', () => {
    const tasks = [task({ id: 't1', title: 'Lavar louça' }), task({ id: 't2', title: 'Lavar o carro' })];
    const ambiguous = planAssistantTurn('excluir tarefa lavar', snapshot({ tasks }));
    expect(ambiguous.kind).toBe('clarify');
    if (ambiguous.kind === 'clarify') expect(ambiguous.options.every((o) => o.followUp.startsWith('excluir tarefa '))).toBe(true);

    const exact = planAssistantTurn('excluir tarefa lavar louça', snapshot({ tasks }));
    expect(exact.kind === 'confirm' && exact.task?.id).toBe('t1');
    expect(exact.kind === 'confirm' && exact.detail).toMatch(/Lixeira/);

    const notePlan = planAssistantTurn('excluir a anotação viagem', snapshot({ notes: [note({ id: 'n9', title: 'Viagem' })] }));
    expect(notePlan.kind === 'confirm' && notePlan.note?.id).toBe('n9');
    expect(notePlan.kind === 'confirm' && notePlan.detail).toMatch(/wikilinks/);

    const eventPlan = planAssistantTurn('cancelar evento dentista', snapshot({ events: [event({ id: 'e9', title: 'Dentista' })] }));
    expect(eventPlan.kind === 'confirm' && eventPlan.event?.id).toBe('e9');
  });

  it('adia para uma data específica calculando os dias a partir do prazo atual', () => {
    const tasks = [task({ id: 't1', title: 'Resumo de biologia', dueDate: TODAY })];
    const plan = planAssistantTurn('adiar resumo de biologia para sexta', snapshot({ tasks }));
    expect(plan.kind).toBe('confirm');
    if (plan.kind === 'confirm') {
      expect(plan.task?.id).toBe('t1');
      expect(plan.days).toBe(3);
      expect(plan.preview).toContain('13/03');
    }
    expect(splitPostponeDate('resumo de biologia para sexta', TODAY)).toEqual({ query: 'resumo de biologia', date: '2026-03-13' });

    const past = planAssistantTurn('adiar resumo de biologia para hoje', snapshot({ tasks }));
    expect(past.kind).toBe('clarify');
    if (past.kind === 'clarify') expect(past.message).toMatch(/Escolha uma data depois/);
  });

  it('navega, troca tema e alterna modo foco pela conversa', () => {
    const nav = planAssistantTurn('abrir finanças', snapshot());
    expect(nav).toMatchObject({ kind: 'answer', ui: { type: 'navigate', to: '/financas' } });
    const unknown = planAssistantTurn('abrir xyz', snapshot());
    expect(unknown.kind).toBe('answer');
    if (unknown.kind === 'answer') expect(unknown.ui).toBeUndefined();

    expect(planAssistantTurn('ativar tema escuro', snapshot())).toMatchObject({ kind: 'answer', ui: { type: 'theme', theme: 'dark' } });
    expect(planAssistantTurn('ativar tema claro', snapshot())).toMatchObject({ kind: 'answer', ui: { type: 'theme', theme: 'light' } });
    expect(planAssistantTurn('ativar modo foco', snapshot())).toMatchObject({ kind: 'answer', ui: { type: 'focus', on: true } });
    expect(planAssistantTurn('sair do modo foco', snapshot())).toMatchObject({ kind: 'answer', ui: { type: 'focus', on: false } });
  });

  it('resume o dia com dados reais', () => {
    const plan = planAssistantTurn('resumo do dia', snapshot({
      tasks: [task({ title: 'Pagar boleto' }), task({ title: 'Estudar', status: 'completed' })],
      events: [event({ title: 'Dentista', startTime: '10:00' })],
      habits: [habit({ name: 'Academia' })],
      notes: [note({ title: 'Ideias' })],
      finance: [tx({ type: 'income', amount: 100 }), tx({ type: 'expense', amount: 25 })],
    }));
    expect(plan.kind).toBe('answer');
    if (plan.kind !== 'answer') return;
    expect(plan.reply.text).toContain('1 tarefa(s) pendente(s)');
    expect(plan.reply.text).toContain('Dentista às 10:00');
    expect(plan.reply.text).toContain('Hábitos: 0/1');
    expect(plan.reply.text).toContain('Pagar boleto');
  });
});

describe('utilitários de navegação e sugestões', () => {
  it('resolve rotas por apelido e ignora prefixo', () => {
    expect(resolveNavigation('abrir minhas anotações')).toMatchObject({ to: '/anotacoes' });
    expect(resolveNavigation('ir para o caixa de entrada')).toMatchObject({ to: '/caixa' });
    expect(resolveNavigation('abrir lugar nenhum')).toBeNull();
  });

  it('separa nota e resolve nomes com exatidão antes de parcial', () => {
    expect(splitNoteDraft('receitas: bolo de cenoura')).toEqual({ title: 'receitas', content: 'bolo de cenoura' });
    const items = [{ id: 'a', title: 'Lavar louça' }, { id: 'b', title: 'Lavar o carro' }];
    expect(resolveNamed(items, (i) => i.title, 'lavar louça')).toMatchObject({ status: 'found', item: { id: 'a' } });
    expect(resolveNamed(items, (i) => i.title, 'lavar')).toMatchObject({ status: 'ambiguous' });
  });

  it('sugere resumo do dia entre os chips', () => {
    const chips = suggestionsFor(snapshot({ finance: [tx()] }));
    expect(chips).toContain('Resumo do dia');
    expect(chips).toContain('Como está meu saldo?');
    expect(chips.length).toBeLessThanOrEqual(5);
  });
});
