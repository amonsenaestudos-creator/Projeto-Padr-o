import type {
  TaskWithSubtasks, EventItem, AssignmentWithSteps, HabitWithLogs, RoutineWithActivities, RoutineLog, FixedBlock,
} from '@/types';
import { isAssignmentDone } from './assignments';
import { isScheduledOn } from './habits';
import { isTaskPending, isTaskOverdue, sortTasksForDashboard } from './priorities';
import { expandRoutineDay } from './routineEngine';
import { withFixedBlocks } from './fixedBlocks';
import { categoryLabel } from '@/utils/labels';
import { formatDateBR } from '@/utils/date';

export type PlanKind = 'task' | 'assignment' | 'habit' | 'custom' | 'break' | 'routine';

export interface PlanSuggestion {
  startTime: string;
  endTime: string;
  title: string;
  kind: PlanKind;
  refId: string | null;
  detail: string;
}

export interface SmartPlanResult {
  blocks: PlanSuggestion[];
  /** Itens pendentes considerados que não couberam no tempo livre de hoje. */
  leftover: number;
  /** Soma do tempo estimado das pendências relevantes para hoje. */
  demandMinutes: number;
  /** Minutos livres disponíveis entre agora e a hora de dormir. */
  availableMinutes: number;
  /** Quanto a demanda relevante passa do tempo livre (0 quando cabe). */
  overflowMinutes: number;
}

interface Slot { start: number; end: number }

const MIN = (h: number, m = 0) => h * 60 + m;

export function parseClock(value: string | null | undefined, fallback: number): number {
  if (!value) return fallback;
  const parts = value.split(':');
  const h = Number(parts[0] ?? NaN);
  const m = Number(parts[1] ?? NaN);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function clockLabel(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const roundUp5 = (m: number) => Math.ceil(m / 5) * 5;

/** Usa a duração estimada real da tarefa quando informada; senão, estima por prioridade e subtarefas. */
export function estimateTaskMinutes(task: TaskWithSubtasks): number {
  if (typeof task.estimatedMinutes === 'number' && task.estimatedMinutes > 0) {
    return Math.max(5, Math.min(240, Math.round(task.estimatedMinutes)));
  }
  const base = task.priority === 'urgent' ? 40 : task.priority === 'high' ? 30 : task.priority === 'medium' ? 20 : 15;
  const pendingSubs = task.subtasks.filter((s) => !s.completed).length;
  return Math.min(55, base + Math.min(15, pendingSubs * 5));
}

function buildFreeSlots(busy: Slot[], windowStart: number, windowEnd: number): Slot[] {
  const clipped = busy
    .map((b) => ({ start: Math.max(windowStart, b.start), end: Math.min(windowEnd, b.end) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);
  const merged: Slot[] = [];
  for (const b of clipped) {
    const last = merged[merged.length - 1];
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end);
    else merged.push({ ...b });
  }
  const slots: Slot[] = [];
  let cursor = windowStart;
  for (const b of merged) {
    if (b.start > cursor) slots.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < windowEnd) slots.push({ start: cursor, end: windowEnd });
  return slots;
}

function takeSlotAt(slots: Slot[], minutes: number, preferredStart: number): Slot | null {
  const slot = slots.find((s) => s.start <= preferredStart && preferredStart + minutes <= s.end);
  if (!slot) return null;
  const placed = { start: preferredStart, end: preferredStart + minutes };
  const nextStart = placed.end + 5;
  if (nextStart >= slot.end) slots.splice(slots.indexOf(slot), 1);
  else {
    const before = { start: slot.start, end: preferredStart };
    if (before.end - before.start >= 5) slots.splice(slots.indexOf(slot), 1, before, { start: nextStart, end: slot.end });
    else slot.start = nextStart;
  }
  return placed;
}

function takeSlot(slots: Slot[], minutes: number, deadline: number | null): Slot | null {
  const minUseful = Math.min(minutes, 15);
  for (const slot of slots) {
    let end = slot.start + minutes;
    if (deadline !== null && deadline > slot.start) end = Math.min(end, deadline);
    if (end - slot.start < minUseful) continue;
    const placed = { start: slot.start, end };
    // 5 minutos de respiro entre blocos
    const nextStart = end + 5;
    if (nextStart >= slot.end) {
      slots.splice(slots.indexOf(slot), 1);
    } else {
      slot.start = nextStart;
    }
    return placed;
  }
  return null;
}

export interface SmartPlanInput {
  today: string;
  now: Date;
  dayStart: string;
  sleepTime: string;
  tasks: TaskWithSubtasks[];
  events: EventItem[];
  /** Bloqueios fixos (aulas, deslocamento, igreja…): ocupam horário e não recebem blocos. */
  fixedBlocks?: FixedBlock[];
  assignments: AssignmentWithSteps[];
  habits: HabitWithLogs[];
  /** Rotinas ativas: atividades de hoje entram como blocos fixos e ocupam a linha do tempo. */
  routines?: RoutineWithActivities[];
  routineLogs?: RoutineLog[];
  maxBlocks?: number;
}

/**
 * Motor local de organização: sem IA externa, sem dados inventados.
 * Usa apenas tarefas, trabalhos, hábitos, rotinas e eventos reais para sugerir
 * blocos de foco nos horários livres entre "agora" e a hora de dormir.
 */
export function generateSmartPlan(input: SmartPlanInput): SmartPlanResult {
  const { today, now, tasks, assignments, habits } = input;
  const events = withFixedBlocks(input.events, input.fixedBlocks ?? [], today);
  const maxBlocks = input.maxBlocks ?? 6;

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const dayStart = parseClock(input.dayStart, MIN(6));
  const dayEnd = parseClock(input.sleepTime, MIN(22, 30));
  const windowStart = roundUp5(Math.max(dayStart, nowMinutes));

  // Pendências que merecem atenção hoje (base das estimativas de demanda e leftover).
  const weekday = new Date(today + 'T00:00:00').getDay();
  const pendingTasks = sortTasksForDashboard(
    tasks.filter((t) => isTaskPending(t) && (!t.availableDays || t.availableDays.includes(weekday))),
    today,
  );
  const relevantTasks = pendingTasks.filter((t) => isTaskOverdue(t, today) || t.dueDate === today || t.priority === 'urgent' || t.priority === 'high');
  const soon = addDaysISO(today, 7);
  const pendingAssignments = assignments
    .filter((a) => !isAssignmentDone(a) && !!a.dueDate && a.dueDate <= soon)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const undoneHabits = habits.filter(
    (h) => h.active && isScheduledOn(h, today) && !h.logs.some((l) => l.date === today && l.completed),
  );
  // Demanda relevante: tarefas atrasadas/de hoje/alta prioridade + trabalhos até 3 dias + 1 hábito âncora.
  const dueSoonAssignments = pendingAssignments.filter((a) => (a.dueDate ?? '') <= addDaysISO(today, 3));
  const demandMinutes =
    relevantTasks.reduce((sum, t) => sum + estimateTaskMinutes(t), 0)
    + dueSoonAssignments.length * 40
    + (undoneHabits.length > 0 ? 10 : 0);

  if (dayEnd - windowStart < 15) {
    return { blocks: [], leftover: 0, demandMinutes, availableMinutes: 0, overflowMinutes: demandMinutes };
  }

  const busy: Slot[] = [];
  const fixedBlocks: PlanSuggestion[] = [];
  for (const ev of events) {
    if (ev.startDate !== today || !ev.startTime) continue;
    const start = parseClock(ev.startTime, -1);
    if (start < 0) continue;
    const end = ev.endTime ? Math.max(start + 15, parseClock(ev.endTime, start + 60)) : start + 60;
    busy.push({ start, end });
  }

  // Atividades da rotina de hoje (já feitas também permanecem visíveis; ignoradas saem do plano).
  for (const o of expandRoutineDay(input.routines ?? [], today, input.routineLogs ?? [])) {
    if (o.log?.status === 'skipped') continue;
    busy.push({ start: o.effectiveStartMin, end: o.effectiveEndMin });
    if (o.effectiveEndMin <= windowStart) continue; // já passou
    const statusNote = o.log?.status === 'done' ? 'concluída' : o.log?.status === 'postponed' ? 'adiada' : 'rotina';
    fixedBlocks.push({
      startTime: clockLabel(o.effectiveStartMin), endTime: clockLabel(o.effectiveEndMin),
      title: o.activity.title, kind: 'routine', refId: o.activity.id,
      detail: `${o.routine.title} • ${statusNote}`,
    });
  }

  const slots = buildFreeSlots(busy, windowStart, dayEnd);
  const availableMinutes = slots.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0);
  const overflowMinutes = Math.max(0, demandMinutes - availableMinutes);
  if (slots.length === 0) {
    return {
      blocks: fixedBlocks.sort((a, b) => a.startTime.localeCompare(b.startTime)),
      leftover: relevantTasks.length + dueSoonAssignments.length,
      demandMinutes, availableMinutes, overflowMinutes,
    };
  }

  const blocks: PlanSuggestion[] = [];
  let variableCount = 0;

  // 1) Tarefas: atrasadas, de hoje e de alta prioridade primeiro.
  for (const task of pendingTasks) {
    if (variableCount >= maxBlocks) break;
    const overdue = isTaskOverdue(task, today);
    const dueToday = task.dueDate === today;
    const deadline = dueToday && task.dueTime ? parseClock(task.dueTime, 0) : null;
    const minutes = estimateTaskMinutes(task);
    const preferred = task.preferredTime ? parseClock(task.preferredTime, -1) : -1;
    let placed = task.flexibility === 'fixed' && preferred >= 0 ? takeSlotAt(slots, minutes, Math.max(preferred, windowStart)) : null;
    if (!placed) {
      if (task.flexibility === 'fixed' && preferred >= 0) continue;
      placed = takeSlot(slots, minutes, deadline);
    }
    if (!placed) continue;
    variableCount++;
    const tags = [
      categoryLabel(task.category),
      overdue ? 'atrasada' : dueToday ? 'para hoje' : task.dueDate ? `prazo ${formatDateBR(task.dueDate)}` : 'sem prazo',
      task.dueTime ? `até ${task.dueTime.slice(0, 5)}` : null,
      `${placed.end - placed.start} min`,
    ].filter(Boolean);
    blocks.push({
      startTime: clockLabel(placed.start), endTime: clockLabel(placed.end),
      title: task.title, kind: 'task', refId: task.id, detail: tags.join(' • '),
    });
  }

  // 2) Trabalhos com prazo próximo (7 dias) ou atrasados: sugere a próxima etapa.
  for (const a of pendingAssignments) {
    if (variableCount >= maxBlocks) break;
    const placed = takeSlot(slots, 40, null);
    if (!placed) continue;
    variableCount++;
    const nextStep = a.steps.find((s) => !s.completed);
    const overdue = (a.dueDate ?? '') < today;
    const detail = [
      overdue ? 'prazo vencido' : a.dueDate === today ? 'entrega hoje' : `entrega ${formatDateBR(a.dueDate ?? '')}`,
      nextStep ? `próxima etapa: ${nextStep.title}` : 'definir a primeira etapa',
      '40 min',
    ].join(' • ');
    blocks.push({
      startTime: clockLabel(placed.start), endTime: clockLabel(placed.end),
      title: `Avançar: ${a.title}`, kind: 'assignment', refId: a.id, detail,
    });
  }

  // 3) Um hábito ainda não feito hoje, como âncora curta (máx. 1).
  for (const h of undoneHabits.slice(0, 1)) {
    if (variableCount >= maxBlocks) break;
    const placed = takeSlot(slots, 10, null);
    if (!placed) continue;
    variableCount++;
    blocks.push({
      startTime: clockLabel(placed.start), endTime: clockLabel(placed.end),
      title: h.name, kind: 'habit', refId: h.id,
      detail: `Hábito${h.time ? ` • ${h.time.slice(0, 5)}` : ''} • 10 min`,
    });
  }

  const all = [...fixedBlocks, ...blocks].sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Itens que mereciam atenção hoje e não entraram no plano.
  const relevantPending = relevantTasks.length + dueSoonAssignments.length;
  const placedRelevant = blocks.filter((b) => b.kind === 'task' || b.kind === 'assignment').length;
  return {
    blocks: all,
    leftover: Math.max(0, relevantPending - placedRelevant),
    demandMinutes, availableMinutes, overflowMinutes,
  };
}

export function addDaysISO(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
