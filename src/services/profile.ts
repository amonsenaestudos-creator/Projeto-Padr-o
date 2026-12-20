import { db } from '@/database/database';
import type { ActivityLogEntry } from '@/types';
import { listActivity } from './history';
import { todayISO } from '@/utils/date';

/**
 * Perfil pessoal ("Meu Espaço").
 *
 * Nada aqui é obrigatório: quem nunca abrir a página continua usando o app
 * como antes. Tudo fica em `settings` (texto) e as imagens no IndexedDB via
 * `photoStore`, só uma miniatura pequena entra no SQLite.
 */

export interface PersonalGoal {
  id: string;
  title: string;
  /** Quantas unidades a meta tem (ex.: 12 livros). */
  target: number;
  /** Quanto já foi feito. */
  progress: number;
  /** Prazo opcional em YYYY-MM-DD. */
  deadline: string | null;
  done: boolean;
}

export interface ProfilePrivacy {
  /** Mostrar estatísticas na página. */
  showStats: boolean;
  /** Mostrar atividade recente na página. */
  showActivity: boolean;
}

export interface Profile {
  nickname: string;
  bio: string;
  photoId: string;
  photoThumb: string;
  coverId: string;
  coverThumb: string;
  goals: PersonalGoal[];
  privacy: ProfilePrivacy;
}

export const PROFILE_KEYS = {
  nickname: 'profile_nickname',
  bio: 'profile_bio',
  photoId: 'profile_photo_id',
  photoThumb: 'profile_photo_thumb',
  coverId: 'profile_cover_id',
  coverThumb: 'profile_cover_thumb',
  goals: 'profile_goals',
  privacy: 'profile_privacy',
} as const;

export const BIO_LIMIT = 240;
export const NICKNAME_LIMIT = 32;
export const GOALS_LIMIT = 12;

const DEFAULT_PRIVACY: ProfilePrivacy = { showStats: true, showActivity: true };

export function parseGoals(raw: string | undefined | null): PersonalGoal[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item, index) => {
      const title = String(item.title ?? '').trim().slice(0, 80);
      const targetRaw = Number(item.target);
      const target = Number.isFinite(targetRaw) && targetRaw > 0 ? Math.min(10000, Math.round(targetRaw)) : 1;
      const progressRaw = Number(item.progress);
      const progress = Number.isFinite(progressRaw) ? Math.max(0, Math.min(target, Math.round(progressRaw))) : 0;
      const deadline = typeof item.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.deadline) ? item.deadline : null;
      return {
        id: String(item.id ?? `goal_${index}`),
        title,
        target,
        progress,
        deadline,
        done: item.done === true || progress >= target,
      };
    })
    .filter((goal) => goal.title.length > 0)
    .slice(0, GOALS_LIMIT);
}

export function serializeGoals(goals: PersonalGoal[]): string {
  return JSON.stringify(goals.slice(0, GOALS_LIMIT));
}

export function parsePrivacy(raw: string | undefined | null): ProfilePrivacy {
  if (!raw) return { ...DEFAULT_PRIVACY };
  try {
    const parsed = JSON.parse(raw) as Partial<ProfilePrivacy>;
    return {
      showStats: parsed.showStats !== false,
      showActivity: parsed.showActivity !== false,
    };
  } catch {
    return { ...DEFAULT_PRIVACY };
  }
}

export function parseProfile(values: Record<string, string | undefined>): Profile {
  return {
    nickname: (values[PROFILE_KEYS.nickname] ?? '').trim().slice(0, NICKNAME_LIMIT),
    bio: (values[PROFILE_KEYS.bio] ?? '').trim().slice(0, BIO_LIMIT),
    photoId: (values[PROFILE_KEYS.photoId] ?? '').trim(),
    photoThumb: (values[PROFILE_KEYS.photoThumb] ?? '').trim(),
    coverId: (values[PROFILE_KEYS.coverId] ?? '').trim(),
    coverThumb: (values[PROFILE_KEYS.coverThumb] ?? '').trim(),
    goals: parseGoals(values[PROFILE_KEYS.goals]),
    privacy: parsePrivacy(values[PROFILE_KEYS.privacy]),
  };
}

export function addGoal(goals: PersonalGoal[], input: { title: string; target?: number; deadline?: string | null }, id: string): PersonalGoal[] {
  const title = input.title.trim().slice(0, 80);
  if (!title || goals.length >= GOALS_LIMIT) return goals;
  const target = input.target && input.target > 0 ? Math.min(10000, Math.round(input.target)) : 1;
  return [
    ...goals,
    { id, title, target, progress: 0, deadline: input.deadline ?? null, done: false },
  ].slice(0, GOALS_LIMIT);
}

export function updateGoal(goals: PersonalGoal[], id: string, patch: Partial<Omit<PersonalGoal, 'id'>>): PersonalGoal[] {
  return goals.map((goal) => {
    if (goal.id !== id) return goal;
    const next: PersonalGoal = { ...goal, ...patch };
    next.target = Math.max(1, Math.min(10000, Math.round(next.target)));
    next.progress = Math.max(0, Math.min(next.target, Math.round(next.progress)));
    const progress = patch.progress === undefined && patch.done === true ? next.target : next.progress;
    return { ...next, progress, done: next.done || progress >= next.target };
  });
}

export function removeGoal(goals: PersonalGoal[], id: string): PersonalGoal[] {
  return goals.filter((goal) => goal.id !== id);
}

export interface ProfileStats {
  tasksCompleted: number;
  tasksOpen: number;
  habitsToday: string;
  journalEntries: number;
  notes: number;
  projectsActive: number;
  activeDays: number;
}

export interface ProfileExport {
  app: 'central-de-rotina';
  kind: 'profile';
  version: 1;
  exportedAt: string;
  identity: {
    name: string;
    nickname: string;
    bio: string;
    avatar: string;
    workspaceName: string;
    tagline: string;
  };
  goals: PersonalGoal[];
  privacy: ProfilePrivacy;
}

/** Exporta apenas preferências de perfil, nunca tarefas, notas ou finanças. */
export function exportProfile(input: {
  name: string; nickname: string; bio: string; avatar: string; workspaceName: string; tagline: string;
  goals: PersonalGoal[]; privacy: ProfilePrivacy; now?: string;
}): string {
  const payload: ProfileExport = {
    app: 'central-de-rotina',
    kind: 'profile',
    version: 1,
    exportedAt: input.now ?? new Date().toISOString(),
    identity: {
      name: input.name.slice(0, 60),
      nickname: input.nickname.slice(0, NICKNAME_LIMIT),
      bio: input.bio.slice(0, BIO_LIMIT),
      avatar: input.avatar,
      workspaceName: input.workspaceName.slice(0, 40),
      tagline: input.tagline.slice(0, 80),
    },
    goals: input.goals,
    privacy: input.privacy,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ParsedProfileExport {
  name: string;
  nickname: string;
  bio: string;
  avatar: string;
  workspaceName: string;
  tagline: string;
  goals: PersonalGoal[];
  privacy: ProfilePrivacy;
}

/** Valida o arquivo de perfil antes de aplicar. Nunca aceita dados além de preferências. */
export function parseProfileExport(raw: string): { ok: true; data: ParsedProfileExport } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'Formato não reconhecido.' };
  const data = parsed as Record<string, unknown>;
  if (data.app !== 'central-de-rotina' || data.kind !== 'profile') {
    return { ok: false, error: 'Este arquivo não é um perfil da Central de Rotina.' };
  }
  const identity = (data.identity && typeof data.identity === 'object' ? data.identity : {}) as Record<string, unknown>;
  const str = (value: unknown, limit: number) => (typeof value === 'string' ? value.trim().slice(0, limit) : '');
  return {
    ok: true,
    data: {
      name: str(identity.name, 60),
      nickname: str(identity.nickname, NICKNAME_LIMIT),
      bio: str(identity.bio, BIO_LIMIT),
      avatar: str(identity.avatar, 24),
      workspaceName: str(identity.workspaceName, 40),
      tagline: str(identity.tagline, 80),
      goals: parseGoals(JSON.stringify(data.goals ?? [])),
      privacy: parsePrivacy(JSON.stringify(data.privacy ?? {})),
    },
  };
}

export async function loadProfileStats(today = todayISO()): Promise<ProfileStats> {
  const count = async (sql: string, params: (string | number | null)[] = []): Promise<number> => {
    const rows = await db.query<{ total: number }>(sql, params);
    return Number(rows[0]?.total ?? 0);
  };

  const [tasksCompleted, tasksOpen, journalEntries, notes, projectsActive, activeDays, habitsDoneToday, habitsTotal] = await Promise.all([
    count("SELECT COUNT(*) AS total FROM tasks WHERE status = 'completed'"),
    count("SELECT COUNT(*) AS total FROM tasks WHERE status IN ('pending', 'in_progress')"),
    count('SELECT COUNT(*) AS total FROM journal_entries'),
    count('SELECT COUNT(*) AS total FROM notes'),
    count("SELECT COUNT(*) AS total FROM projects WHERE status = 'active'"),
    count("SELECT COUNT(DISTINCT substr(created_at, 1, 10)) AS total FROM activity_log WHERE created_at >= ?", [today.slice(0, 8) + '01']),
    count('SELECT COUNT(*) AS total FROM habit_logs WHERE completed = 1 AND date = ?', [today]),
    count('SELECT COUNT(*) AS total FROM habits WHERE active = 1'),
  ]);

  return {
    tasksCompleted,
    tasksOpen,
    habitsToday: `${habitsDoneToday}/${habitsTotal}`,
    journalEntries,
    notes,
    projectsActive,
    activeDays,
  };
}

export async function loadRecentActivity(limit = 8): Promise<ActivityLogEntry[]> {
  try {
    return await listActivity(limit);
  } catch {
    return [];
  }
}
