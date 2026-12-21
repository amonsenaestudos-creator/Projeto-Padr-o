import { formatDateBR, todayISO } from '@/utils/date';
import type { AssistantConfirmPlan } from './assistant';
import { describeParsed, formatBRL } from './assistant';
import {
  completeTaskWithUndoInfo,
  createTask,
  deleteTask,
  deleteTaskCascade,
  getTask,
  postponeTask,
  restoreDeletedTask,
  undoTaskCompletion,
  undoTaskPostpone,
} from './tasks';
import { createEvent, deleteEvent, restoreDeletedEvent } from './events';
import { createNote, deleteNote, restoreDeletedNote } from './notes';
import { createProject, deleteProject } from './projects';
import { createAssignment, deleteAssignment } from './assignments';
import { addTransaction, deleteTransaction } from './life';
import { toggleHabitDay } from './habits';
import { listRecentDeletionsOf } from './recentDeletions';

/**
 * Executa uma ação do assistente SOMENTE depois da confirmação da prévia.
 * Toda ação devolve também uma função de desfazer, usada pelo botão da conversa.
 */
export interface AssistantActionResult {
  message: string;
  undo?: () => Promise<string>;
}

/** Acha o registro da lixeira correspondente ao item recém-excluído. */
function latestDeletionId(kind: 'task' | 'note' | 'event', payloadId: string): string | null {
  const entry = listRecentDeletionsOf(kind).find((item) => (item.payload as { id?: string } | null)?.id === payloadId);
  return entry?.id ?? null;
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

  if (plan.intent === 'create_event') {
    const draft = plan.eventDraft;
    if (!draft) throw new Error('Prévia sem dados do compromisso.');
    const created = await createEvent({
      title: draft.title,
      type: draft.type,
      startDate: draft.startDate,
      startTime: draft.startTime,
      description: '',
      location: '',
    });
    const when = `${formatDateBR(created.startDate)}${created.startTime ? ` às ${created.startTime}` : ''}`;
    return {
      message: `Agendei “${created.title}” para ${when}. Está na Agenda.`,
      undo: async () => {
        await deleteEvent(created.id);
        return `Agendamento de “${created.title}” removido da Agenda.`;
      },
    };
  }

  if (plan.intent === 'create_note') {
    const draft = plan.noteDraft;
    if (!draft) throw new Error('Prévia sem dados da anotação.');
    const id = await createNote({
      title: draft.title,
      content: draft.content,
      category: draft.category,
      tags: [],
      pinned: false,
    });
    return {
      message: `Criei a anotação “${draft.title}”. Você pode abri-la em Anotações.`,
      undo: async () => {
        await deleteNote(id);
        return `Anotação “${draft.title}” removida (continua recuperável na Lixeira).`;
      },
    };
  }

  if (plan.intent === 'create_project') {
    const draft = plan.projectDraft;
    if (!draft) throw new Error('Prévia sem dados do projeto.');
    const id = await createProject({
      name: draft.name,
      status: 'active',
      dueDate: draft.dueDate,
      description: '',
      objective: '',
    });
    return {
      message: `Criei o projeto “${draft.name}” como ativo. Adicione etapas e tarefas em Projetos.`,
      undo: async () => {
        await deleteProject(id);
        return `Projeto “${draft.name}” removido.`;
      },
    };
  }

  if (plan.intent === 'create_assignment') {
    const draft = plan.assignmentDraft;
    if (!draft) throw new Error('Prévia sem dados do trabalho.');
    const created = await createAssignment({
      title: draft.title,
      dueDate: draft.dueDate,
      priority: draft.priority,
      status: 'not_started',
      description: '',
      notes: '',
    });
    const when = created.dueDate ? `Entrega em ${formatDateBR(created.dueDate)}.` : 'Sem prazo de entrega.';
    return {
      message: `Criei o trabalho “${created.title}”. ${when} Está em Trabalhos.`,
      undo: async () => {
        await deleteAssignment(created.id);
        return `Trabalho “${created.title}” removido.`;
      },
    };
  }

  if (plan.intent === 'create_finance') {
    const draft = plan.financeDraft;
    if (!draft) throw new Error('Prévia sem dados do lançamento.');
    const id = await addTransaction({
      type: draft.type,
      amount: draft.amount,
      category: draft.category,
      description: draft.description,
      date: draft.date,
      method: draft.method,
    });
    const what = draft.type === 'income' ? 'recebimento' : 'gasto';
    return {
      message: `Registrei o ${what} de ${formatBRL(draft.amount)} — “${draft.description}” (${draft.categoryLabel}).`,
      undo: async () => {
        await deleteTransaction(id);
        return `Lançamento de ${formatBRL(draft.amount)} removido de Finanças.`;
      },
    };
  }

  if (plan.intent === 'toggle_habit') {
    const habit = plan.habit;
    if (!habit) throw new Error('Prévia sem hábito identificado.');
    await toggleHabitDay(habit.id, today);
    return {
      message: `Marquei o hábito “${habit.name}” como feito hoje (${formatDateBR(today)}).`,
      undo: async () => {
        await toggleHabitDay(habit.id, today);
        return `Marcação de “${habit.name}” em ${formatDateBR(today)} desfeita.`;
      },
    };
  }

  if (plan.intent === 'delete_task') {
    const target = plan.task;
    if (!target) throw new Error('Prévia sem tarefa identificada.');
    const current = await getTask(target.id);
    if (!current) throw new Error(`A tarefa “${target.title}” não existe mais. Nada foi alterado.`);
    await deleteTask(current.id);
    const deletionId = latestDeletionId('task', current.id);
    if (!deletionId) throw new Error('A tarefa foi excluída, mas o registro da Lixeira não foi encontrado.');
    return {
      message: `Excluí a tarefa “${current.title}”. Ela está em Dados & IA → Lixeira e pode ser restaurada.`,
      undo: async () => {
        await restoreDeletedTask(deletionId);
        return `Tarefa “${current.title}” restaurada.`;
      },
    };
  }

  if (plan.intent === 'delete_note') {
    const note = plan.note;
    if (!note) throw new Error('Prévia sem anotação identificada.');
    await deleteNote(note.id);
    const deletionId = latestDeletionId('note', note.id);
    if (!deletionId) throw new Error('A anotação foi excluída, mas o registro da Lixeira não foi encontrado.');
    return {
      message: `Excluí a anotação “${note.title}”. Ela está em Dados & IA → Lixeira (os vínculos [[wikilinks]] não voltam ao restaurar).`,
      undo: async () => {
        const ok = await restoreDeletedNote(deletionId);
        if (!ok) throw new Error('A anotação não pôde ser restaurada pela Lixeira.');
        return `Anotação “${note.title}” restaurada.`;
      },
    };
  }

  if (plan.intent === 'delete_event') {
    const event = plan.event;
    if (!event) throw new Error('Prévia sem compromisso identificado.');
    await deleteEvent(event.id);
    const deletionId = latestDeletionId('event', event.id);
    if (!deletionId) throw new Error('O compromisso foi excluído, mas o registro da Lixeira não foi encontrado.');
    return {
      message: `Excluí o compromisso “${event.title}” (${formatDateBR(event.startDate)}). Ele está em Dados & IA → Lixeira.`,
      undo: async () => {
        await restoreDeletedEvent(deletionId);
        return `Compromisso “${event.title}” restaurado na Agenda.`;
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
