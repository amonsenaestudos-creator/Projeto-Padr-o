import type {
  AssignmentWithSteps, EventItem, HabitWithLogs, ProjectWithDetails, SubjectWithData, TaskWithSubtasks,
} from '@/types';
import { isAssignmentDone } from './assignments';
import { computeAttendance, computeAverage } from './academics';
import { habitCompletionInWindow, daysBetween } from './routineEngine';
import { addDaysISO } from './smartPlanner';
import { prioritizeTasks } from './organization';

function projectProgressLocal(project: Pick<ProjectWithDetails, 'steps'>): { done: number; total: number; pct: number } {
  const total = project.steps.length;
  const done = project.steps.filter((s) => s.completed).length;
  return { done, total, pct: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export interface DailyReviewInput {
  date: string;
  tasks: TaskWithSubtasks[];
  events: EventItem[];
  assignments?: AssignmentWithSteps[];
}

export interface DailyReview {
  date: string;
  completedToday: TaskWithSubtasks[];
  pendingToday: TaskWithSubtasks[];
  overdue: TaskWithSubtasks[];
  reopened: TaskWithSubtasks[];
  postponed: TaskWithSubtasks[];
  tomorrowTasks: TaskWithSubtasks[];
  nextEvents: EventItem[];
  summary: string[];
}

/** Revisão diária: fatos reais do dia e preparação do dia seguinte. */
export function buildDailyReview(input: DailyReviewInput): DailyReview {
  const { date, tasks, events, assignments = [] } = input;
  const tomorrow = addDaysISO(date, 1);
  const completedToday = tasks.filter((t) => t.status === 'completed' && (t.completedAt ?? '').slice(0, 10) === date);
  const pending = tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress');
  const pendingToday = pending.filter((t) => t.dueDate === date);
  const overdue = pending
    .filter((t) => t.dueDate !== null && t.dueDate < date)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  const reopened = pending.filter((t) => t.postponeCount > 0);
  const postponed = [...reopened].sort((a, b) => b.postponeCount - a.postponeCount);
  const tomorrowTasks = pending
    .filter((t) => t.dueDate === tomorrow)
    .sort((a, b) => (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99'));
  const nextEvents = events
    .filter((e) => e.startDate >= tomorrow)
    .sort((a, b) => (a.startDate + (a.startTime ?? '')).localeCompare(b.startDate + (b.startTime ?? '')))
    .slice(0, 6);
  const tomorrowAssignmentCount = assignments.filter((a) => !isAssignmentDone(a) && a.dueDate === tomorrow).length;

  const summary: string[] = [];
  summary.push(
    completedToday.length === 0
      ? 'Nenhuma tarefa concluída hoje ainda.'
      : `${completedToday.length} tarefa(s) concluída(s) hoje.`,
  );
  if (pendingToday.length > 0) summary.push(`${pendingToday.length} tarefa(s) ainda para hoje.`);
  if (overdue.length > 0) summary.push(`${overdue.length} tarefa(s) atrasada(s) pedindo decisão.`);
  if (tomorrowTasks.length > 0) summary.push(`Amanhã começa com ${tomorrowTasks.length} tarefa(s) com prazo.`);
  if (tomorrowAssignmentCount > 0) summary.push(`${tomorrowAssignmentCount} trabalho(s) com entrega amanhã.`);
  if (nextEvents.length > 0) summary.push(`Próximo compromisso: ${nextEvents[0]!.title} em ${nextEvents[0]!.startDate.split('-').reverse().join('/')}.`);

  return { date, completedToday, pendingToday, overdue, reopened, postponed, tomorrowTasks, nextEvents, summary };
}

export interface WeeklyReviewInput {
  from: string;
  to: string;
  today: string;
  tasks: TaskWithSubtasks[];
  assignments: AssignmentWithSteps[];
  subjects: SubjectWithData[];
  habits: HabitWithLogs[];
  projects: ProjectWithDetails[];
}

export interface WeeklyReview {
  from: string;
  to: string;
  completed: TaskWithSubtasks[];
  stillOpen: TaskWithSubtasks[];
  pendingBySubject: Array<{ subject: string; count: number; overdue: number }>;
  subjectAlerts: Array<{ subjectId: string; name: string; reason: string }>;
  habitEvolution: Array<{ habitId: string; name: string; done: number; scheduled: number; pct: number | null }>;
  activeProjects: Array<{ id: string; name: string; pct: number; dueDate: string | null; overdue: boolean }>;
  topPriorities: Array<{ taskId: string; title: string; score: number; reasons: string[]; nextAction: string }>;
  summary: string[];
}

/** Revisão semanal: usa apenas dados reais do período e das pendências atuais. */
export function buildWeeklyReview(input: WeeklyReviewInput): WeeklyReview {
  const { from, to, today, tasks, assignments, subjects, habits, projects } = input;
  const inPeriod = (iso: string | null | undefined) => !!iso && iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;

  const completed = tasks.filter((t) => t.status === 'completed' && inPeriod(t.completedAt));
  const pending = tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress' || t.status === 'postponed');
  const stillOpen = pending.filter((t) => t.dueDate !== null && t.dueDate <= to)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));

  // Pendências por disciplina (trabalhos abertos + nomes de disciplina)
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const pendingMap = new Map<string, { count: number; overdue: number }>();
  for (const a of assignments) {
    if (isAssignmentDone(a)) continue;
    const key = a.subjectId && subjectName.has(a.subjectId) ? subjectName.get(a.subjectId)! : 'Sem disciplina';
    const entry = pendingMap.get(key) ?? { count: 0, overdue: 0 };
    entry.count++;
    if (a.dueDate && a.dueDate < today) entry.overdue++;
    pendingMap.set(key, entry);
  }
  const pendingBySubject = [...pendingMap.entries()]
    .map(([subject, v]) => ({ subject, ...v }))
    .sort((a, b) => b.overdue - a.overdue || b.count - a.count || a.subject.localeCompare(b.subject));

  // Matérias que pedem atenção: média abaixo do mínimo, frequência baixa ou trabalho atrasado
  const subjectAlerts: WeeklyReview['subjectAlerts'] = [];
  for (const s of subjects) {
    if (s.status === 'archived') continue;
    const avg = computeAverage(s);
    const att = computeAttendance(s);
    const pendingCount = assignments.filter((a) => a.subjectId === s.id && !isAssignmentDone(a) && !!a.dueDate && a.dueDate < today).length;
    const reasons: string[] = [];
    const min = s.rule?.passingGrade ?? s.minGrade;
    if (avg.value !== null && avg.value < min) reasons.push(`média ${avg.label} abaixo de ${min}`);
    if (att.pct !== null && att.pct < 75) reasons.push(`frequência ${att.pct}%`);
    if (pendingCount > 0) reasons.push(`${pendingCount} trabalho(s) atrasado(s)`);
    if (reasons.length > 0) subjectAlerts.push({ subjectId: s.id, name: s.name, reason: reasons.join(' • ') });
  }

  const habitEvolution = habits.filter((h) => h.active).map((h) => {
    const stats = habitCompletionInWindow(h, from, to);
    return { habitId: h.id, name: h.name, done: stats.done, scheduled: stats.scheduled, pct: stats.pct };
  });

  const activeProjects = projects
    .filter((p) => p.status === 'active')
    .map((p) => {
      const progress = projectProgressLocal(p);
      return { id: p.id, name: p.name, pct: progress.pct, dueDate: p.dueDate, overdue: !!p.dueDate && p.dueDate < today };
    });

  const topPriorities = prioritizeTasks(tasks, today).slice(0, 5).map((r) => ({
    taskId: r.task.id, title: r.task.title, score: r.explanation.score, reasons: r.explanation.reasons, nextAction: r.explanation.nextAction,
  }));

  const summary: string[] = [];
  summary.push(`${completed.length} tarefa(s) concluída(s) entre ${from.split('-').reverse().join('/')} e ${to.split('-').reverse().join('/')}.`);
  summary.push(`${stillOpen.length} tarefa(s) em aberto com prazo até o fim do período.`);
  if (pendingBySubject.length > 0) summary.push(`${pendingBySubject.reduce((s, p) => s + p.count, 0)} trabalho(s) pendente(s) em ${pendingBySubject.length} disciplina(s)/grupo(s).`);
  if (subjectAlerts.length > 0) summary.push(`${subjectAlerts.length} disciplina(s) pedindo atenção.`);
  if (activeProjects.length > 0) summary.push(`${activeProjects.length} projeto(s) ativo(s).`);
  const avgHabit = habitEvolution.filter((h) => h.pct !== null);
  if (avgHabit.length > 0) {
    const pct = Math.round(avgHabit.reduce((s, h) => s + (h.pct ?? 0), 0) / avgHabit.length);
    summary.push(`Hábitos ativos: média de ${pct}% de consistência no período.`);
  }

  return { from, to, completed, stillOpen, pendingBySubject, subjectAlerts, habitEvolution, activeProjects, topPriorities, summary };
}

/** Próxima semana sugerida (segunda a domingo) a partir de uma data de referência. */
export function weekRange(reference: string): { from: string; to: string } {
  const day = new Date(reference + 'T00:00:00').getDay(); // 0=dom
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  const from = addDaysISO(reference, offsetToMonday);
  const to = addDaysISO(from, 6);
  return { from, to };
}

export { daysBetween };
