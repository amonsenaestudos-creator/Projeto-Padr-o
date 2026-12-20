import type { AssistantSnapshot } from '@/services/assistant';
import { isAssignmentDone } from '@/services/assignments';
import { isScheduledOn } from '@/services/habits';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { addDaysISO } from '@/services/smartPlanner';
import { findConflicts, unionMinutes, type BusyRange } from '@/services/routineEngine';
import { formatDateBR, todayISO } from '@/utils/date';

/**
 * Organizador do dia (segundo cérebro, sem alterar nada).
 *
 * Lê o mesmo retrato local usado pelo assistente e devolve sugestões curtas,
 * cada uma com motivo real e um caminho de tela. Nenhuma tarefa é concluída,
 * adiada ou apagada aqui: agir sempre passa por prévia e confirmação do
 * assistente ou por um botão na tela.
 */

export type OrganizeTone = 'danger' | 'warn' | 'info' | 'ok';

export interface OrganizeSuggestion {
  id: string;
  kind: 'task' | 'assignment' | 'habit' | 'focus';
  title: string;
  reason: string;
  /** Rota para abrir o módulo certo e decidir com calma. */
  to: string;
  tone: OrganizeTone;
  /** Frase pronta para o assistente (só sugestão; ele pede confirmação). */
  ask?: string;
}

export interface OrganizerBrief {
  date: string;
  headline: string;
  counts: {
    pending: number;
    overdue: number;
    today: number;
    habitsLeft: number;
    assignmentsSoon: number;
    /** Sobreposições entre compromissos com horário hoje. */
    conflicts: number;
    /** Minutos já ocupados hoje por compromissos + estimativas das tarefas. */
    plannedMinutes: number;
  };
  /** Avisos factuais do dia (conflitos de horário e sobrecarga). */
  overloaded: boolean;
  suggestions: OrganizeSuggestion[];
}

/** Janela considerada para o dia (16 h). Não é uma promessa, só um limite para avisar. */
const DAY_WINDOW_MINUTES = 16 * 60;

function toMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minutesLabel(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours}h` : `${hours}h${String(minutes).padStart(2, '0')}`;
}

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

function sortByDue<T extends { dueDate: string | null; dueTime?: string | null; priority?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
    (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
    (PRIORITY_RANK[a.priority ?? 'medium'] ?? 2) - (PRIORITY_RANK[b.priority ?? 'medium'] ?? 2));
}

export function buildOrganizerBrief(snapshot: AssistantSnapshot): OrganizerBrief {
  const today = snapshot.today ?? todayISO();
  const pending = snapshot.tasks.filter(isTaskPending);
  const overdue = sortByDue(pending.filter((t) => isTaskOverdue(t, today)));
  const todayTasks = sortByDue(pending.filter((t) => t.dueDate === today && !isTaskOverdue(t, today)));
  const undated = pending.filter((t) => !t.dueDate);

  const habitsLeft = snapshot.habits.filter((h) =>
    h.active && isScheduledOn(h, today) && !h.logs.some((l) => l.completed && l.date === today));

  const horizon = addDaysISO(today, 3);
  const assignmentsSoon = sortByDue(
    snapshot.assignments.filter((a) => !isAssignmentDone(a) && !!a.dueDate && a.dueDate <= horizon),
  );

  // Conflitos e sobrecarga: só fatos do dia (compromissos com início e fim + estimativas das tarefas de hoje).
  const eventRanges: BusyRange[] = [];
  for (const event of snapshot.events) {
    const lastDay = event.endDate ?? event.startDate;
    if (event.startDate > today || lastDay < today) continue;
    const start = toMinutes(event.startTime);
    const end = toMinutes(event.endTime);
    if (start === null || end === null || end <= start) continue;
    eventRanges.push({ label: event.title, start, end, kind: 'event', refId: event.id });
  }
  const conflicts = findConflicts(eventRanges);
  const eventMinutes = unionMinutes(eventRanges);
  const taskMinutes = todayTasks.reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0);
  const plannedMinutes = eventMinutes + taskMinutes;
  const overloaded = plannedMinutes > DAY_WINDOW_MINUTES * 0.75;

  const suggestions: OrganizeSuggestion[] = [];

  for (const conflict of conflicts.slice(0, 2)) {
    suggestions.push({
      id: `conflict:${conflict.a.refId ?? conflict.a.label}:${conflict.b.refId ?? conflict.b.label}`,
      kind: 'focus',
      title: `“${conflict.a.label}” e “${conflict.b.label}” se sobrepõem`,
      reason: `Os dois ocupam das ${clockLabel(conflict.overlapStart)} às ${clockLabel(conflict.overlapEnd)}. Ajuste um deles na Agenda.`,
      to: '/agenda',
      tone: 'danger',
    });
  }

  if (overloaded) {
    suggestions.push({
      id: 'overload',
      kind: 'focus',
      title: 'Dia cheio pelo que já está marcado',
      reason: `Compromissos e estimativas de hoje somam ${minutesLabel(plannedMinutes)}. Considere adiar algo de menor prioridade; eu não mudo nada sem você pedir.`,
      to: '/',
      tone: 'warn',
    });
  }

  for (const task of overdue.slice(0, 2)) {
    suggestions.push({
      id: `overdue:${task.id}`,
      kind: 'task',
      title: task.title,
      reason: task.dueDate
        ? `Atrasada desde ${formatDateBR(task.dueDate)}. Decida: concluir ou adiar para amanhã.`
        : 'Atrasada e sem data. Concluir ou dar um novo dia resolve.',
      to: '/tarefas',
      tone: 'danger',
      ask: `concluir ${task.title}`,
    });
  }

  for (const item of assignmentsSoon.slice(0, 2)) {
    const isOverdue = item.dueDate! < today;
    suggestions.push({
      id: `assignment:${item.id}`,
      kind: 'assignment',
      title: item.title,
      reason: isOverdue
        ? `Entrega atrasada desde ${formatDateBR(item.dueDate!)}. Veja o que falta e marque o andamento.`
        : item.dueDate === today
          ? 'Entrega para hoje. Abra para revisar o que ainda falta.'
          : `Entrega em ${formatDateBR(item.dueDate!)}. Adiantar uma etapa hoje evita correria.`,
      to: '/trabalhos',
      tone: isOverdue ? 'danger' : 'warn',
    });
  }

  for (const task of todayTasks.slice(0, 2)) {
    if (suggestions.some((s) => s.id === `overdue:${task.id}`)) continue;
    const time = task.dueTime ? ` às ${task.dueTime.slice(0, 5)}` : '';
    suggestions.push({
      id: `today:${task.id}`,
      kind: 'task',
      title: task.title,
      reason: `Para hoje${time}${task.estimatedMinutes ? ` · ~${task.estimatedMinutes} min` : ''}.`,
      to: '/tarefas',
      tone: task.priority === 'urgent' || task.priority === 'high' ? 'warn' : 'info',
      ask: `concluir ${task.title}`,
    });
  }

  for (const habit of habitsLeft.slice(0, 2)) {
    suggestions.push({
      id: `habit:${habit.id}`,
      kind: 'habit',
      title: habit.name,
      reason: 'Hábito de hoje ainda não marcado. Vale só um registro rápido.',
      to: '/habitos',
      tone: 'ok',
    });
  }

  if (suggestions.length < 3 && undated.length > 0) {
    const task = undated[0]!;
    suggestions.push({
      id: `undated:${task.id}`,
      kind: 'focus',
      title: task.title,
      reason: 'Está sem prazo. Escolher um dia (ou concluir) tira ela da lista parada.',
      to: '/tarefas',
      tone: 'info',
    });
  }

  const top = suggestions.slice(0, 5);
  const counts = {
    pending: pending.length,
    overdue: overdue.length,
    today: todayTasks.length,
    habitsLeft: habitsLeft.length,
    assignmentsSoon: assignmentsSoon.length,
    conflicts: conflicts.length,
    plannedMinutes,
  };

  let headline: string;
  if (counts.conflicts > 0) {
    headline = `${counts.conflicts} conflito${counts.conflicts === 1 ? '' : 's'} de horário na agenda de hoje pede${counts.conflicts === 1 ? '' : 'm'} uma decisão.`;
  } else if (overloaded) {
    headline = `Hoje já soma ${minutesLabel(plannedMinutes)} entre compromissos e tarefas. Vale escolher o que fica para depois.`;
  } else if (counts.overdue > 0) {
    headline = `${counts.overdue} tarefa${counts.overdue === 1 ? '' : 's'} atrasada${counts.overdue === 1 ? '' : 's'} pede${counts.overdue === 1 ? '' : 'm'} uma decisão primeiro.`;
  } else if (counts.assignmentsSoon > 0) {
    headline = `${counts.assignmentsSoon} entrega${counts.assignmentsSoon === 1 ? '' : 's'} nos próximos 3 dias.`;
  } else if (counts.today > 0) {
    headline = `${counts.today} tarefa${counts.today === 1 ? '' : 's'} para hoje${counts.habitsLeft ? ` e ${counts.habitsLeft} hábito${counts.habitsLeft === 1 ? '' : 's'} pendente${counts.habitsLeft === 1 ? '' : 's'}` : ''}.`;
  } else if (counts.habitsLeft > 0) {
    headline = `${counts.habitsLeft} hábito${counts.habitsLeft === 1 ? '' : 's'} de hoje ainda sem registro.`;
  } else if (counts.pending > 0) {
    headline = `Sem urgências para hoje; ${counts.pending} tarefa${counts.pending === 1 ? '' : 's'} segue${counts.pending === 1 ? '' : 'm'} em aberto sem data próxima.`;
  } else {
    headline = 'Nada urgente agora: nenhuma tarefa pendente.';
  }

  return { date: today, headline, counts, overloaded, suggestions: top };
}
