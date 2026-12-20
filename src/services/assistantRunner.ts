import { formatDateBR, todayISO } from '@/utils/date';
import type { AssistantConfirmPlan } from './assistant';
import { describeParsed } from './assistant';
import {
  completeTaskWithUndoInfo,
  createTask,
  deleteTaskCascade,
  getTask,
  postponeTask,
  undoTaskCompletion,
  undoTaskPostpone,
} from './tasks';

/**
 * Executa uma ação do assistente SOMENTE depois da confirmação da prévia.
 * Toda ação devolve também uma função de desfazer, usada pelo botão da conversa.
 */
export interface AssistantActionResult {
  message: string;
  undo?: () => Promise<string>;
}

export async function executeAssistantPlan(
  plan: AssistantConfirmPlan,
  today: string = todayISO(),
): Promise<AssistantActionResult> {
  if (plan.intent === 'create_task') {
    const parsed = plan.parsed;
    if (!parsed) throw new Error('Prévia sem dados da tarefa.');
    const created = await createTask({
      title: parsed.title,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      priority: parsed.priority,
      category: parsed.category,
      estimatedMinutes: parsed.estimatedMinutes,
      status: 'pending',
    });
    const when = describeParsed(parsed, today);
    return {
      message: `Criei a tarefa “${created.title}”${when ? `, ${when}` : ', sem prazo, aparece em Tarefas'}.`,
      undo: async () => {
        await deleteTaskCascade(created.id);
        return `Criação de “${created.title}” desfeita.`;
      },
    };
  }

  if (plan.intent === 'note_to_task') {
    const note = plan.note;
    if (!note) throw new Error('Prévia sem anotação de origem.');
    const created = await createTask({
      title: note.title,
      dueDate: today,
      priority: 'medium',
      category: 'personal',
      status: 'pending',
    });
    return {
      message: `Criei a tarefa “${created.title}” a partir da anotação. A anotação continua intacta.`,
      undo: async () => {
        await deleteTaskCascade(created.id);
        return `Tarefa criada a partir de “${note.title}” removida. A anotação segue salva.`;
      },
    };
  }

  if (!plan.task) throw new Error('Prévia sem tarefa identificada.');
  const current = await getTask(plan.task.id);
  if (!current) throw new Error(`A tarefa “${plan.task.title}” não existe mais. Nada foi alterado.`);

  if (plan.intent === 'complete_task') {
    if (current.status === 'completed') throw new Error(`“${current.title}” já estava concluída. Nada foi alterado.`);
    const outcome = await completeTaskWithUndoInfo(current.id);
    return {
      message: `Concluí “${outcome.task.title}”.${outcome.spawnedId ? ' A próxima ocorrência da recorrência já foi agendada.' : ''}`,
      undo: async () => {
        await undoTaskCompletion(current.id, outcome.previousStatus, outcome.spawnedId);
        return `Conclusão de “${current.title}” desfeita${outcome.spawnedId ? ' e a próxima ocorrência removida' : ''}.`;
      },
    };
  }

  const before = {
    dueDate: current.dueDate,
    originalDueDate: current.originalDueDate,
    postponeCount: current.postponeCount,
    status: current.status,
    completedAt: current.completedAt,
  };
  const updated = await postponeTask(current.id, plan.days ?? 1, today);
  return {
    message: `Adiei “${updated.title}” para ${updated.dueDate ? formatDateBR(updated.dueDate) : 'amanhã'}. Se preferir outro dia, ajuste em Tarefas.`,
    undo: async () => {
      await undoTaskPostpone(current.id, before);
      return `“${current.title}” voltou para ${before.dueDate ? formatDateBR(before.dueDate) : 'sem prazo'}.`;
    },
  };
}
