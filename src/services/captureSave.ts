import { addInbox } from './inbox';
import { createTask } from './tasks';
import { createEvent } from './events';
import { createNote } from './notes';
import { createHabit } from './habits';
import { addLeisure, addTransaction } from './life';
import { classifyCapture, type CaptureDraft, type CaptureKind } from './capture';
import { todayISO } from '@/utils/date';

/**
 * Gravação da captura universal.
 *
 * Fica separado da classificação para o bundle principal não carregar os
 * serviços de todos os módulos só por causa da folha de captura.
 */

export interface CaptureSaveResult {
  kind: CaptureKind;
  id: string;
  message: string;
}

/**
 * Salva o rascunho no módulo escolhido. Lança erro explicando o que falta em
 * vez de gravar dado incompleto (ex.: gasto sem valor).
 */
export async function saveCapture(draft: CaptureDraft, today: string = todayISO()): Promise<CaptureSaveResult> {
  if (!draft.raw.trim() && !draft.title.trim()) throw new Error('Escreva algo para capturar.');

  if (draft.kind === 'finance') {
    const amount = draft.finance?.amount ?? null;
    if (amount == null) throw new Error('Informe o valor antes de lançar em Finanças.');
    await addTransaction({
      type: draft.finance?.type ?? 'expense',
      amount,
      category: draft.finance?.category ?? 'outros',
      description: draft.finance?.description || draft.title,
      date: today,
      method: 'pix',
      notes: `Capturado em uma frase: “${draft.raw.slice(0, 200)}”`,
    });
    return { kind: 'finance', id: '', message: 'Lançado em Finanças.' };
  }

  if (draft.kind === 'leisure') {
    await addLeisure({ title: draft.title, kind: draft.leisureKind ?? 'atividade', notes: draft.raw });
    return { kind: 'leisure', id: '', message: 'Guardado na lista de Lazer.' };
  }

  if (draft.kind === 'habit') {
    const weekly = draft.habit?.frequency === 'weekly';
    await createHabit({
      name: draft.title,
      category: 'personal',
      time: null,
      weekdays: null,
      frequency: weekly ? 'weekly' : 'daily',
      targetCount: weekly ? Math.min(7, Math.max(1, draft.habit?.targetPerWeek ?? 3)) : 1,
      reminderEnabled: false,
    });
    return { kind: 'habit', id: '', message: 'Hábito criado. Marque no painel ao longo do dia.' };
  }

  if (draft.kind === 'note') {
    await createNote({ title: draft.title.slice(0, 80), content: draft.raw, category: draft.category === 'study' ? 'study' : 'personal', tags: [], pinned: false });
    return { kind: 'note', id: '', message: 'Anotação criada.' };
  }

  if (draft.kind === 'event') {
    const event = await createEvent({
      title: draft.title,
      description: '',
      type: draft.eventType ?? 'appointment',
      startDate: draft.dueDate ?? today,
      startTime: draft.dueTime,
      endDate: null,
      endTime: null,
      location: '',
      relatedSubjectId: null,
    });
    return { kind: 'event', id: event.id, message: 'Compromisso criado na Agenda.' };
  }

  if (draft.kind === 'inbox') {
    const item = await addInbox(draft.raw);
    return { kind: 'inbox', id: item.id, message: 'Guardado na Caixa de entrada.' };
  }

  const task = await createTask({
    title: draft.title,
    dueDate: draft.dueDate ?? today,
    dueTime: draft.dueTime,
    priority: draft.priority,
    category: draft.category,
    estimatedMinutes: draft.estimatedMinutes,
  });
  return { kind: 'task', id: task.id, message: 'Tarefa criada.' };
}
