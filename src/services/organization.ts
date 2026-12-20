import type {
  AssignmentWithSteps, EventItem, FixedBlock, HabitWithLogs, RoutineLog, RoutineWithActivities, TaskWithSubtasks,
} from '@/types';
import { isTaskOverdue, isTaskPending } from './priorities';
import { daysBetween, evaluateDayLoad } from './routineEngine';
import { addDaysISO, estimateTaskMinutes, generateSmartPlan, parseClock, type PlanSuggestion } from './smartPlanner';
import { withFixedBlocks } from './fixedBlocks';
import { formatDateBR } from '@/utils/date';

/* ------------------------------------------------------------------ */
/* Explicação de prioridade (determinística e testável)                */
/* ------------------------------------------------------------------ */

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export interface TaskPriorityExplanation {
  score: number;
  level: PriorityLevel;
  reasons: string[];
  nextAction: string;
}

const PRIORITY_BASE: Record<TaskWithSubtasks['priority'], number> = { urgent: 50, high: 35, medium: 20, low: 8 };
const PRIORITY_LABEL: Record<TaskWithSubtasks['priority'], string> = { urgent: 'urgente', high: 'alta', medium: 'média', low: 'baixa' };

/**
 * Calcula um score explicável para uma tarefa pendente considerando prioridade definida,
 * prazo, atraso, duração estimada e histórico de adiamentos. Não usa relógio interno.
 */
export function explainTaskPriority(task: TaskWithSubtasks, today: string): TaskPriorityExplanation {
  const reasons: string[] = [];
  let score = PRIORITY_BASE[task.priority];
  reasons.push(`Prioridade ${PRIORITY_LABEL[task.priority]}`);

  if (task.dueDate) {
    const diff = daysBetween(today, task.dueDate);
    if (diff < 0) {
      const late = Math.abs(diff);
      score += 30 + Math.min(15, late * 3);
      reasons.push(`Atrasada há ${late} ${late === 1 ? 'dia' : 'dias'} (prazo ${formatDateBR(task.dueDate)})`);
    } else if (diff === 0) {
      score += 25;
      reasons.push('O prazo é hoje');
    } else if (diff === 1) {
      score += 15;
      reasons.push('O prazo é amanhã');
    } else if (diff <= 3) {
      score += 9;
      reasons.push(`Faltam ${diff} dias para o prazo`);
    } else if (diff <= 7) {
      score += 4;
      reasons.push(`Prazo nesta semana (${formatDateBR(task.dueDate)})`);
    }
  }

  if (task.postponeCount > 0) {
    score += Math.min(12, task.postponeCount * 4);
    reasons.push(`Já foi adiada ${task.postponeCount} ${task.postponeCount === 1 ? 'vez' : 'vezes'}`);
  }

  const minutes = estimateTaskMinutes(task);
  if (minutes <= 15 && task.dueDate && task.dueDate <= addDaysISO(today, 1)) {
    score += 3;
    reasons.push(`Curta (~${minutes} min): boa para encaixar hoje`);
  } else if (minutes >= 90) {
    reasons.push(`Longa (~${minutes} min): divida em blocos`);
  }

  const overdue = isTaskOverdue(task, today);
  const dueToday = task.dueDate === today;
  let nextAction: string;
  if (overdue) nextAction = 'Reagendar ou concluir hoje';
  else if (dueToday) nextAction = 'Fazer hoje';
  else if (task.dueDate === addDaysISO(today, 1)) nextAction = 'Avançar hoje ou amanhã';
  else if (!task.dueDate) nextAction = 'Definir um prazo';
  else nextAction = 'Planejar para os próximos dias';

  const level: PriorityLevel = score >= 75 ? 'critical' : score >= 50 ? 'high' : score >= 30 ? 'medium' : 'low';
  return { score, level, reasons, nextAction };
}

export interface RankedTask {
  task: TaskWithSubtasks;
  explanation: TaskPriorityExplanation;
}

/** Ordena tarefas pendentes pelo score explicado (empate: prazo mais próximo, depois prioridade). */
export function prioritizeTasks(tasks: TaskWithSubtasks[], today: string): RankedTask[] {
  return tasks
    .filter(isTaskPending)
    .map((task) => ({ task, explanation: explainTaskPriority(task, today) }))
    .sort((a, b) =>
      b.explanation.score - a.explanation.score ||
      (a.task.dueDate ?? '9999').localeCompare(b.task.dueDate ?? '9999') ||
      PRIORITY_BASE[b.task.priority] - PRIORITY_BASE[a.task.priority],
    );
}

/* ------------------------------------------------------------------ */
/* Reorganização sugerida (nunca aplicada automaticamente)             */
/* ------------------------------------------------------------------ */

export type ReorgKind = 'schedule' | 'postpone' | 'backlog';

export interface ReorgAction {
  id: string;
  kind: ReorgKind;
  taskId: string;
  title: string;
  /** Para 'schedule': horário sugerido hoje. */
  startTime?: string;
  endTime?: string;
  minutes?: number;
  /** Para 'postpone': novo prazo sugerido. */
  proposedDate?: string;
  rationale: string;
  reasons: string[];
  score: number;
}

export interface ReplanInput {
  today: string;
  now: Date;
  tasks: TaskWithSubtasks[];
  events: EventItem[];
  fixedBlocks?: FixedBlock[];
  assignments?: AssignmentWithSteps[];
  habits?: HabitWithLogs[];
  routines?: RoutineWithActivities[];
  routineLogs?: RoutineLog[];
  dayStart: string;
  sleepTime: string;
}

export interface ReplanResult {
  actions: ReorgAction[];
  /** Minutos livres entre agora e a hora de dormir. */
  freeMinutesToday: number;
  /** Minutos livres totais do dia (janela início–dormir menos ocupados). */
  dayFreeMinutes: number;
  plannedTaskIds: string[];
  ranked: RankedTask[];
  /** Minutos de pendências relevantes para hoje e sobra sobre o tempo livre. */
  demandMinutes: number;
  availableMinutes: number;
  overflowMinutes: number;
}

/** Próximo dia (a partir de amanhã) em que a data não é domingo; heurística simples para adiamento sugerido. */
function nextWorkingDate(today: string): string {
  let next = addDaysISO(today, 1);
  if (new Date(next + 'T00:00:00').getDay() === 0) next = addDaysISO(next, 1);
  return next;
}

/**
 * Monta um plano para o restante de hoje e propõe o que fazer com o que não couber.
 * As ações são apenas sugestões: prazos nunca são alterados sem o usuário confirmar.
 */
export function suggestReplan(input: ReplanInput): ReplanResult {
  const { today, now, tasks, events, fixedBlocks = [], assignments = [], habits = [], routines = [], routineLogs = [], dayStart, sleepTime } = input;
  const mergedEvents = withFixedBlocks(events, fixedBlocks, today);
  const ranked = prioritizeTasks(tasks, today);

  // Capacidade real do dia (inclui eventos, bloqueios fixos e rotinas)
  const load = evaluateDayLoad({ date: today, routines, routineLogs, events: mergedEvents, dayStart, sleepTime });
  const dayFreeMinutes = Math.max(0, load.availableMinutes - load.plannedMinutes);

  // Plano para o restante de hoje, respeitando eventos, bloqueios fixos e rotinas
  const plan = generateSmartPlan({
    today, now, dayStart, sleepTime, tasks, events: mergedEvents, assignments, habits, routines, routineLogs, maxBlocks: 6,
  });
  const taskBlocks = plan.blocks.filter((b): b is PlanSuggestion & { refId: string } => b.kind === 'task' && !!b.refId);
  const plannedIds = new Set(taskBlocks.map((b) => b.refId));

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const sleepMinutes = parseClock(sleepTime, 22 * 60 + 30);
  // Minutos livres entre agora e dormir = total livre do dia − minutos livres já decorridos
  const elapsedFree = computeElapsedFreeMinutes(today, now, mergedEvents, routines, routineLogs, dayStart, sleepTime);
  const freeMinutesToday = Math.max(0, dayFreeMinutes - elapsedFree);
  void nowMinutes; void sleepMinutes;

  const byId = new Map(ranked.map((r) => [r.task.id, r]));
  const actions: ReorgAction[] = [];

  for (const block of taskBlocks.sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    const r = byId.get(block.refId);
    if (!r) continue;
    const minutes = estimateTaskMinutes(r.task);
    actions.push({
      id: `schedule:${r.task.id}`,
      kind: 'schedule', taskId: r.task.id, title: r.task.title,
      startTime: block.startTime, endTime: block.endTime, minutes,
      rationale: `Cabe hoje das ${block.startTime} às ${block.endTime} (${minutes} min), respeitando aulas, compromissos, bloqueios e rotinas.`,
      reasons: r.explanation.reasons, score: r.explanation.score,
    });
  }

  const unscheduled = ranked.filter((r) => !plannedIds.has(r.task.id));
  const tomorrow = nextWorkingDate(today);
  const dueOrCritical = unscheduled.filter((r) => isTaskOverdue(r.task, today) || r.task.dueDate === today || r.explanation.level === 'critical' || r.task.postponeCount > 0);
  const rest = unscheduled.filter((r) => !dueOrCritical.includes(r));

  for (const r of dueOrCritical) {
    const minutes = estimateTaskMinutes(r.task);
    actions.push({
      id: `postpone:${r.task.id}`,
      kind: 'postpone', taskId: r.task.id, title: r.task.title, minutes, proposedDate: tomorrow,
      rationale: `Não coube no tempo livre restante de hoje (~${freeMinutesToday} min livres, precisa de ~${minutes} min). Sugestão: mover para ${formatDateBR(tomorrow)} — nada muda sem você confirmar.`,
      reasons: r.explanation.reasons, score: r.explanation.score,
    });
  }
  for (const r of rest.slice(0, 3)) {
    const minutes = estimateTaskMinutes(r.task);
    actions.push({
      id: `backlog:${r.task.id}`,
      kind: 'backlog', taskId: r.task.id, title: r.task.title, minutes,
      rationale: `Sem espaço hoje (~${minutes} min). Pode continuar na lista para os próximos dias, sem alterar o prazo.`,
      reasons: r.explanation.reasons, score: r.explanation.score,
    });
  }

  return {
    actions, freeMinutesToday, dayFreeMinutes, plannedTaskIds: [...plannedIds], ranked,
    demandMinutes: plan.demandMinutes, availableMinutes: plan.availableMinutes, overflowMinutes: plan.overflowMinutes,
  };
}

function computeElapsedFreeMinutes(
  date: string, now: Date, events: EventItem[], routines: RoutineWithActivities[], logs: RoutineLog[], dayStart: string, sleepTime: string,
): number {
  const windowStart = parseClock(dayStart, 6 * 60);
  const windowEnd = Math.max(windowStart + 60, parseClock(sleepTime, 22 * 60 + 30));
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const end = Math.min(nowMin, windowEnd);
  if (end <= windowStart) return 0;
  // Reaproveita evaluateDayLoad com uma "janela" que termina agora para medir o que já passou.
  const loadNow = evaluateDayLoad({
    date, routines, routineLogs: logs, events,
    dayStart, sleepTime: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`,
  });
  // plannedMinutes dentro da janela truncada: aproxima minutos ocupados já decorridos
  const elapsedAvailable = end - windowStart;
  // evaluateDayLoad garante janela mínima de 60 min; corrige quando o dia acabou de começar
  const occupied = Math.min(loadNow.plannedMinutes, elapsedAvailable);
  return Math.max(0, elapsedAvailable - occupied);
}
