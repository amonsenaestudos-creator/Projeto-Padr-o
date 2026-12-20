import { db } from '@/database/database';

/**
 * Conquistas discretas: derivadas dos dados reais, sem gamificação agressiva e
 * sem armazenar nada além do que já existe. Nada é enviado para fora.
 */

export interface AchievementStats {
  tasks: number;
  completedTasks: number;
  notes: number;
  inboxItems: number;
  habitDays: number;
  libraryItems: number;
  focusSessions: number;
  musicTracks: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  hint: string;
  current: number;
  target: number;
  unlocked: boolean;
  /** Escondida até ser desbloqueada (easter egg discreto). */
  secret?: boolean;
}

const RULES: Array<Omit<Achievement, 'current' | 'unlocked'> & { metric: keyof AchievementStats }> = [
  { id: 'first-capture', title: 'Primeira captura', description: 'Você guardou a primeira coisa no app.', hint: 'Crie uma tarefa, nota ou item na caixa de entrada.', metric: 'tasks', target: 1 },
  { id: 'ten-tasks', title: 'Dez tarefas', description: 'Dez tarefas registradas — o começo de um ritmo.', hint: 'Registre 10 tarefas.', metric: 'tasks', target: 10 },
  { id: 'fifty-done', title: 'Cinquenta feitas', description: '50 tarefas concluídas.', hint: 'Conclua 50 tarefas.', metric: 'completedTasks', target: 50 },
  { id: 'note-keeper', title: 'Caderno vivo', description: '25 anotações guardadas.', hint: 'Guarde 25 anotações.', metric: 'notes', target: 25 },
  { id: 'inbox-zero', title: 'Triagem em dia', description: 'Você já esvaziou a caixa de entrada alguma vez.', hint: 'Guarde e organize itens da caixa (10 registros).', metric: 'inboxItems', target: 10 },
  { id: 'habit-week', title: 'Sete dias marcados', description: 'Sete dias de hábito registrados.', hint: 'Marque hábitos em 7 dias diferentes.', metric: 'habitDays', target: 7 },
  { id: 'librarian', title: 'Bibliotecário', description: 'Cinco itens na biblioteca.', hint: 'Guarde 5 itens na biblioteca.', metric: 'libraryItems', target: 5 },
  { id: 'focus-ten', title: 'Foco em série', description: 'Dez sessões de foco concluídas.', hint: 'Conclua 10 sessões no timer de foco.', metric: 'focusSessions', target: 10 },
  { id: 'melomaniac', title: 'Trilha sonora', description: 'Vinte faixas organizadas em playlists.', hint: 'Organize 20 faixas na música.', metric: 'musicTracks', target: 20 },
  { id: 'night-owl', title: 'Coruja', description: 'Você abriu a página de créditos e encontrou este segredo.', hint: '???', metric: 'tasks', target: 1, secret: true },
];

export function evaluateAchievements(stats: AchievementStats): Achievement[] {
  return RULES.map((rule) => {
    const current = stats[rule.metric];
    const unlocked = current >= rule.target;
    return {
      id: rule.id,
      title: rule.title,
      description: rule.description,
      hint: rule.hint,
      current: Math.min(current, rule.target),
      target: rule.target,
      unlocked,
      secret: rule.secret,
    };
  });
}

export async function loadAchievementStats(): Promise<AchievementStats> {
  const count = async (sql: string, params: Array<string | number> = []): Promise<number> => {
    const rows = await db.query<{ total: number }>(sql, params);
    return Number(rows[0]?.total ?? 0);
  };
  const [tasks, completedTasks, notes, inboxItems, habitDays, libraryItems, focusSessions, musicTracks] = await Promise.all([
    count('SELECT COUNT(*) AS total FROM tasks'),
    count("SELECT COUNT(*) AS total FROM tasks WHERE status = 'completed'"),
    count('SELECT COUNT(*) AS total FROM notes'),
    count('SELECT COUNT(*) AS total FROM inbox_items'),
    count('SELECT COUNT(DISTINCT date) AS total FROM habit_logs WHERE completed = 1'),
    count('SELECT COUNT(*) AS total FROM library_items'),
    count('SELECT COUNT(*) AS total FROM focus_sessions'),
    count('SELECT COUNT(*) AS total FROM music_tracks'),
  ]);
  return { tasks, completedTasks, notes, inboxItems, habitDays, libraryItems, focusSessions, musicTracks };
}
