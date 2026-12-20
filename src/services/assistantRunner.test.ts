import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantConfirmPlan } from './assistant';
import type { TaskWithSubtasks } from '@/types';

const tasksMock = vi.hoisted(() => ({
  createTask: vi.fn(),
  getTask: vi.fn(),
  completeTaskWithUndoInfo: vi.fn(),
  undoTaskCompletion: vi.fn(),
  postponeTask: vi.fn(),
  undoTaskPostpone: vi.fn(),
  deleteTaskCascade: vi.fn(),
}));

vi.mock('./tasks', () => tasksMock);

import { executeAssistantPlan } from './assistantRunner';

const task = (over: Partial<TaskWithSubtasks> = {}): TaskWithSubtasks => ({
  id: 't1', title: 'Estudar matemática', description: '', dueDate: '2026-06-10', dueTime: null,
  priority: 'medium', category: 'study', status: 'pending', repeatRule: 'none', repeatDays: null,
  reminderMinutes: null, estimatedMinutes: 30, projectId: null, preferredTime: null, availableDays: null,
  flexibility: 'flexible', originalDueDate: null, postponeCount: 0, completedAt: null,
  createdAt: '', updatedAt: '', subtasks: [], ...over,
});

describe('executeAssistantPlan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    const note = {
      id: 'n1', title: 'Montar portfólio', content: 'juntar projetos', category: 'ideas', tags: [],
      pinned: false, createdAt: '2026-06-01', updatedAt: '2026-06-01',
    };
    const plan: AssistantConfirmPlan = { kind: 'confirm', intent: 'note_to_task', preview: 'Criar tarefa a partir da anotação', note };
    const result = await executeAssistantPlan(plan, '2026-06-10');
    expect(tasksMock.createTask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Montar portfólio', dueDate: '2026-06-10', status: 'pending' }));
    expect(result.message).toContain('anotação continua intacta');
    await result.undo!();
    expect(tasksMock.deleteTaskCascade).toHaveBeenCalledWith('da-nota');
  });
});
