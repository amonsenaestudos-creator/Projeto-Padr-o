import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantConfirmPlan } from './assistant';
import type { EventItem, HabitWithLogs, Note, TaskWithSubtasks } from '@/types';
import { clearRecentDeletions, recordRecentDeletion } from './recentDeletions';

const tasksMock = vi.hoisted(() => ({
  createTask: vi.fn(),
  getTask: vi.fn(),
  completeTaskWithUndoInfo: vi.fn(),
  undoTaskCompletion: vi.fn(),
  postponeTask: vi.fn(),
  undoTaskPostpone: vi.fn(),
  deleteTaskCascade: vi.fn(),
  deleteTask: vi.fn(),
  restoreDeletedTask: vi.fn(),
}));
const eventsMock = vi.hoisted(() => ({ createEvent: vi.fn(), deleteEvent: vi.fn(), restoreDeletedEvent: vi.fn() }));
const notesMock = vi.hoisted(() => ({ createNote: vi.fn(), deleteNote: vi.fn(), restoreDeletedNote: vi.fn() }));
const projectsMock = vi.hoisted(() => ({ createProject: vi.fn(), deleteProject: vi.fn() }));
const assignmentsMock = vi.hoisted(() => ({ createAssignment: vi.fn(), deleteAssignment: vi.fn() }));
const lifeMock = vi.hoisted(() => ({ addTransaction: vi.fn(), deleteTransaction: vi.fn() }));
const habitsMock = vi.hoisted(() => ({ toggleHabitDay: vi.fn() }));

vi.mock('./tasks', () => tasksMock);
vi.mock('./events', () => eventsMock);
vi.mock('./notes', () => notesMock);
vi.mock('./projects', () => projectsMock);
vi.mock('./assignments', () => assignmentsMock);
vi.mock('./life', () => lifeMock);
vi.mock('./habits', () => habitsMock);

import { executeAssistantPlan } from './assistantRunner';

const task = (over: Partial<TaskWithSubtasks> = {}): TaskWithSubtasks => ({
  id: 't1', title: 'Estudar matemática', description: '', dueDate: '2026-06-10', dueTime: null,
  priority: 'medium', category: 'study', status: 'pending', repeatRule: 'none', repeatDays: null,
  reminderMinutes: null, estimatedMinutes: 30, projectId: null, preferredTime: null, availableDays: null,
  flexibility: 'flexible', originalDueDate: null, postponeCount: 0, completedAt: null,
  createdAt: '', updatedAt: '', subtasks: [], ...over,
});

const note = (over: Partial<Note> = {}): Note => ({
  id: 'n1', title: 'Montar portfólio', content: 'juntar os projetos do ano', category: 'ideas', tags: [],
  pinned: false, createdAt: '2026-06-01', updatedAt: '2026-06-01', ...over,
});

describe('executeAssistantPlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRecentDeletions();
  });

  it('cria a tarefa só ao executar e desfaz apagando a criada', async () => {
    tasksMock.createTask.mockResolvedValue(task({ id: 'nova', title: 'Pagar boleto', dueDate: '2026-06-10' }));
    const plan: AssistantConfirmPlan = {
      kind: 'confirm', intent: 'create_task', preview: 'Criar “Pagar boleto”', parsed: {
        title: 'Pagar boleto', dueDate: '2026-06-10', dueTime: null, priority: 'medium', category: 'other',
        estimatedMinutes: null, recognized: { date: '10/06' },
      },
    };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(tasksMock.createTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pagar boleto', status: 'pending' }));
    expect(result.message).toContain('Pagar boleto');
    expect(result.undo).toBeTypeOf('function');
    await result.undo!();
    expect(tasksMock.deleteTaskCascade).toHaveBeenCalledWith('nova');
  });

  it('conclui a tarefa e desfaz com o status anterior e ocorrência criada', async () => {
    const current = task();
    tasksMock.getTask.mockResolvedValue(current);
    tasksMock.completeTaskWithUndoInfo.mockResolvedValue({ task: { ...current, status: 'completed' }, previousStatus: 'pending', spawnedId: 't2' });
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'complete_task', preview: 'Concluir', task: current };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(result.message).toContain('próxima ocorrência');
    await result.undo!();
    expect(tasksMock.undoTaskCompletion).toHaveBeenCalledWith('t1', 'pending', 't2');
  });

  it('avisa quando a tarefa mudou de estado e não altera nada', async () => {
    tasksMock.getTask.mockResolvedValue(task({ status: 'completed' }));
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'complete_task', preview: 'Concluir', task: task() };
    await expect(executeAssistantPlan(plan, '2026-06-10')).rejects.toThrow(/já estava concluída/);
    expect(tasksMock.completeTaskWithUndoInfo).not.toHaveBeenCalled();
  });

  it('avisa quando a tarefa foi apagada entre a prévia e a confirmação', async () => {
    tasksMock.getTask.mockResolvedValue(null);
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'postpone_task', preview: 'Adiar', task: task(), days: 2 };
    await expect(executeAssistantPlan(plan, '2026-06-10')).rejects.toThrow(/não existe mais/);
    expect(tasksMock.postponeTask).not.toHaveBeenCalled();
  });

  it('adia e desfaz voltando aos campos anteriores', async () => {
    const current = task({ postponeCount: 0 });
    tasksMock.getTask.mockResolvedValue(current);
    tasksMock.postponeTask.mockResolvedValue({ ...current, dueDate: '2026-06-12', postponeCount: 1 });
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'postpone_task', preview: 'Adiar', task: current, days: 2 };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(tasksMock.postponeTask).toHaveBeenCalledWith('t1', 2, '2026-06-10');
    expect(result.message).toContain('Adiei');
    await result.undo!();
    expect(tasksMock.undoTaskPostpone).toHaveBeenCalledWith('t1', {
      dueDate: '2026-06-10', originalDueDate: null, postponeCount: 0, status: 'pending', completedAt: null,
    });
  });

  it('transforma anotação em tarefa sem alterar a anotação e desfaz apagando só a tarefa', async () => {
    tasksMock.createTask.mockResolvedValue(task({ id: 'da-nota', title: 'Montar portfólio', dueDate: '2026-06-10' }));
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'note_to_task', preview: 'Criar tarefa a partir da anotação', note: note() };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(tasksMock.createTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Montar portfólio', dueDate: '2026-06-10', status: 'pending' }));
    expect(result.message).toContain('anotação continua intacta');
    await result.undo!();
    expect(tasksMock.deleteTaskCascade).toHaveBeenCalledWith('da-nota');
  });

  it('agenda um compromisso e desfaz excluindo-o', async () => {
    eventsMock.createEvent.mockResolvedValue({
      id: 'e1', title: 'Dentista', description: '', type: 'appointment', startDate: '2026-06-11', startTime: '10:00',
      endDate: null, endTime: null, location: '', relatedSubjectId: null, createdAt: '', updatedAt: '',
    } as EventItem);
    const plan: AssistantConfirmPlan = {
      kind: 'confirm', intent: 'create_event', preview: 'Agendar',
      eventDraft: { title: 'Dentista', startDate: '2026-06-11', startTime: '10:00', type: 'appointment' },
    };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(eventsMock.createEvent).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dentista', startDate: '2026-06-11', startTime: '10:00' }));
    expect(result.message).toContain('11/06');
    await result.undo!();
    expect(eventsMock.deleteEvent).toHaveBeenCalledWith('e1');
  });

  it('cria anotação, projeto, trabalho e lançamento financeiro com desfazer próprio', async () => {
    notesMock.createNote.mockResolvedValue('nota-1');
    const madeNote = await executeAssistantPlan({
      kind: 'confirm', intent: 'create_note', preview: 'Criar anotação',
      noteDraft: { title: 'Ideias', content: 'caneca', category: 'personal' },
    }, '2026-06-10');
    expect(madeNote.message).toContain('Ideias');
    await madeNote.undo!();
    expect(notesMock.deleteNote).toHaveBeenCalledWith('nota-1');

    projectsMock.createProject.mockResolvedValue('proj-1');
    const madeProject = await executeAssistantPlan({
      kind: 'confirm', intent: 'create_project', preview: 'Criar projeto',
      projectDraft: { name: 'Horta em casa', dueDate: null },
    }, '2026-06-10');
    expect(madeProject.message).toContain('Horta em casa');
    await madeProject.undo!();
    expect(projectsMock.deleteProject).toHaveBeenCalledWith('proj-1');

    assignmentsMock.createAssignment.mockResolvedValue({ id: 'a1', title: 'Maquete', dueDate: '2026-06-12' });
    const madeAssignment = await executeAssistantPlan({
      kind: 'confirm', intent: 'create_assignment', preview: 'Criar trabalho',
      assignmentDraft: { title: 'Maquete', dueDate: '2026-06-12', priority: 'medium' },
    }, '2026-06-10');
    expect(madeAssignment.message).toContain('12/06');
    await madeAssignment.undo!();
    expect(assignmentsMock.deleteAssignment).toHaveBeenCalledWith('a1');

    lifeMock.addTransaction.mockResolvedValue('tx-1');
    const madeTx = await executeAssistantPlan({
      kind: 'confirm', intent: 'create_finance', preview: 'Registrar gasto',
      financeDraft: { type: 'expense', amount: 25, category: 'alimentacao', categoryLabel: 'Alimentação', description: 'Lanche', date: '2026-06-10', method: 'dinheiro' },
    }, '2026-06-10');
    expect(madeTx.message).toContain('R$');
    await madeTx.undo!();
    expect(lifeMock.deleteTransaction).toHaveBeenCalledWith('tx-1');
  });

  it('marca hábito do dia e desfaz desmarcando', async () => {
    const habit: HabitWithLogs = {
      id: 'h1', name: 'Academia', category: 'workout', time: null, weekdays: null, frequency: 'daily', targetCount: 1,
      reminderEnabled: false, active: true, createdAt: '', updatedAt: '', logs: [],
    };
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'toggle_habit', preview: 'Marcar', habit };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(habitsMock.toggleHabitDay).toHaveBeenCalledWith('h1', '2026-06-10');
    expect(result.message).toContain('Academia');
    await result.undo!();
    expect(habitsMock.toggleHabitDay).toHaveBeenCalledTimes(2);
  });

  it('exclui anotação e desfaz restaurando da lixeira', async () => {
    const target = note();
    notesMock.deleteNote.mockImplementation(async () => {
      recordRecentDeletion({ kind: 'note', label: target.title, deletedAt: '2026-06-10', payload: target });
    });
    notesMock.restoreDeletedNote.mockResolvedValue(true);
    const result = await executeAssistantPlan({ kind: 'confirm', intent: 'delete_note', preview: 'Excluir', note: target }, '2026-06-10');
    expect(notesMock.deleteNote).toHaveBeenCalledWith('n1');
    expect(result.message).toContain('Lixeira');
    await result.undo!();
    expect(notesMock.restoreDeletedNote).toHaveBeenCalledTimes(1);
  });

  it('exclui tarefa e desfaz restaurando da lixeira', async () => {
    const current = task();
    tasksMock.getTask.mockResolvedValue(current);
    tasksMock.deleteTask.mockImplementation(async () => {
      recordRecentDeletion({ kind: 'task', label: current.title, deletedAt: '2026-06-10', payload: current });
    });
    tasksMock.restoreDeletedTask.mockResolvedValue(current);
    const result = await executeAssistantPlan({ kind: 'confirm', intent: 'delete_task', preview: 'Excluir', task: current }, '2026-06-10');
    expect(tasksMock.deleteTask).toHaveBeenCalledWith('t1');
    expect(result.message).toContain('Excluí');
    await result.undo!();
    expect(tasksMock.restoreDeletedTask).toHaveBeenCalledTimes(1);
  });
});
