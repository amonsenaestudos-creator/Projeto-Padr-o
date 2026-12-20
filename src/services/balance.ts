import type { AssignmentWithSteps, HabitWithLogs, Project, RoutineLog, RoutineWithActivities, TaskWithSubtasks } from '@/types';
import { daysBetween } from './routineEngine';

/**
 * Equilíbrio entre áreas: descobre quais áreas da vida estão recebendo atenção
 * e quais estão sendo deixadas de lado. A ideia vem de "balance wheel" /
 * weekly review: em vez de contar só tarefas, olhar o conjunto (estudo,
 * projetos, treino, autocuidado, casa) e mostrar onde há silêncio.
 *
 * Tudo é calculado localmente, com os dados que já estão carregados no painel.
 */

export type AreaId = 'estudos' | 'projetos' | 'treino' | 'autocuidado' | 'casa';
export type AreaStatus = 'ok' | 'atencao' | 'negligenciada' | 'sem-dados';

export interface AreaBalance {
  id: AreaId;
  label: string;
  /** O que conta como atividade nessa área. */
  hint: string;
  to: string;
  lastDate: string | null;
  daysSince: number | null;
  /** Quantas atividades registradas nos últimos 7 dias. */
  hits7: number;
  status: AreaStatus;
}

export interface BalanceInput {
  today: string;
  tasks: TaskWithSubtasks[];
  habits: HabitWithLogs[];
  assignments: AssignmentWithSteps[];
  projects: Project[];
  routines?: RoutineWithActivities[];
  routineLogs?: RoutineLog[];
}

const AREA_META: Record<AreaId, { label: string; hint: string; to: string }> = {
  estudos: { label: 'Estudos', hint: 'Tarefas escolares, trabalhos e blocos de estudo da rotina', to: '/estudos' },
  projetos: { label: 'Projetos e programação', hint: 'Tarefas livres, projetos e notas', to: '/projetos' },
  treino: { label: 'Treino e movimento', hint: 'Tarefas de treino e blocos de exercício', to: '/treinos' },
  autocuidado: { label: 'Autocuidado', hint: 'Hábitos pessoais e tarefas de cuidado', to: '/habitos' },
  casa: { label: 'Casa e organização', hint: 'Hábitos e tarefas domésticas', to: '/tarefas' },
};

const AREA_ORDER: AreaId[] = ['estudos', 'projetos', 'treino', 'autocuidado', 'casa'];

function isoOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const slice = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(slice) ? slice : null;
}

export function computeAreaBalance(input: BalanceInput): AreaBalance[] {
  const { today, tasks, habits, assignments, projects, routines = [], routineLogs = [] } = input;
  const dates: Record<AreaId, string[]> = { estudos: [], projetos: [], treino: [], autocuidado: [], casa: [] };
  const push = (area: AreaId, date: string | null) => {
    if (date && date <= today) dates[area].push(date);
  };

  const taskArea: Record<string, AreaId> = {
    school: 'estudos',
    study: 'estudos',
    workout: 'treino',
    home: 'casa',
    personal: 'autocuidado',
    other: 'projetos',
  };
  for (const task of tasks) {
    if (task.status !== 'completed') continue;
    push(taskArea[task.category] ?? 'projetos', isoOf(task.completedAt) ?? isoOf(task.dueDate));
  }

  for (const assignment of assignments) {
    push('estudos', isoOf(assignment.updatedAt) ?? isoOf(assignment.dueDate));
  }

  for (const habit of habits) {
    const area: AreaId = habit.category === 'home' ? 'casa' : habit.category === 'workout' ? 'treino' : 'autocuidado';
    for (const log of habit.logs) {
      if (log.completed) push(area, isoOf(log.date));
    }
  }

  for (const project of projects) {
    push('projetos', isoOf(project.updatedAt) ?? isoOf(project.createdAt));
  }

  const activityKind = new Map<string, string>();
  for (const routine of routines) {
    for (const activity of routine.activities) activityKind.set(activity.id, activity.kind);
  }
  for (const log of routineLogs) {
    if (log.status !== 'done') continue;
    const kind = activityKind.get(log.activityId);
    const area: AreaId | null = kind === 'study' ? 'estudos' : kind === 'exercise' ? 'treino' : kind === 'focus' ? 'projetos' : null;
    if (area) push(area, isoOf(log.date));
  }

  return AREA_ORDER.map((id) => {
    const sorted = dates[id].sort();
    const lastDate = sorted.length > 0 ? sorted[sorted.length - 1]! : null;
    const daysSince = lastDate ? daysBetween(lastDate, today) : null;
    const hits7 = dates[id].filter((d) => daysBetween(d, today) <= 6).length;
    const status: AreaStatus = daysSince === null
      ? 'sem-dados'
      : daysSince <= 2 ? 'ok' : daysSince <= 6 ? 'atencao' : 'negligenciada';
    return { id, ...AREA_META[id], lastDate, daysSince, hits7, status };
  });
}

/** Áreas que pedem atenção agora (as com mais dias sem registro vêm primeiro). */
export function areasNeedingAttention(balance: AreaBalance[]): AreaBalance[] {
  const weight: Record<AreaStatus, number> = { negligenciada: 0, atencao: 1, ok: 2, 'sem-dados': 3 };
  return balance
    .filter((a) => a.status === 'negligenciada' || a.status === 'atencao')
    .sort((a, b) => weight[a.status] - weight[b.status] || (b.daysSince ?? 0) - (a.daysSince ?? 0));
}

export function areaStatusLabel(status: AreaStatus): string {
  switch (status) {
    case 'ok': return 'Em dia';
    case 'atencao': return 'Pedindo atenção';
    // Rótulo neutro: dias sem registro não significam descuido.
    case 'negligenciada': return 'Há dias sem registro';
    default: return 'Sem registros';
  }
}
