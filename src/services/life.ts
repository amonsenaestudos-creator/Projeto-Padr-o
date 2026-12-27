import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';

/* ============================== FINANÇAS ============================== */

export type TxType = 'income' | 'expense';
export interface FinanceTx {
  id: string; type: TxType; amount: number; category: string; description: string;
  date: string; method: string; notes: string; createdAt: string;
}
export interface FinanceBudget { category: string; monthlyLimit: number }
export interface FinanceGoal {
  id: string; name: string; target: number; saved: number; deadline: string | null; notes: string; createdAt: string;
}

export const INCOME_CATEGORIES = ['mesada', 'presentes', 'trabalhos', 'outros'] as const;
export const EXPENSE_CATEGORIES = ['alimentacao', 'transporte', 'lazer', 'tecnologia', 'vestuario', 'saude', 'educacao', 'outros'] as const;
export const CATEGORY_PT: Record<string, string> = {
  mesada: 'Mesada', presentes: 'Presentes', trabalhos: 'Trabalhos', outros: 'Outros',
  alimentacao: 'Alimentação', transporte: 'Transporte', lazer: 'Lazer', tecnologia: 'Tecnologia',
  vestuario: 'Vestuário', saude: 'Saúde', educacao: 'Educação',
};
export const METHOD_PT: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', outro: 'Outro',
};
export const catLabel = (c: string) => CATEGORY_PT[c] ?? c;

function mapTx(r: any): FinanceTx {
  return {
    id: String(r.id), type: r.type === 'income' ? 'income' : 'expense', amount: Number(r.amount) || 0,
    category: String(r.category ?? 'outros'), description: String(r.description ?? ''), date: String(r.date),
    method: String(r.method ?? 'pix'), notes: String(r.notes ?? ''), createdAt: String(r.created_at),
  };
}

export async function listTransactions(): Promise<FinanceTx[]> {
  const rows = await db.query<any>('SELECT * FROM finance_transactions ORDER BY date DESC, created_at DESC');
  return rows.map(mapTx);
}
export async function addTransaction(i: { type: TxType; amount: number; category: string; description: string; date: string; method: string; notes?: string }): Promise<string> {
  if (!Number.isFinite(i.amount) || i.amount <= 0) throw new Error('Informe um valor maior que zero.');
  const id = createId();
  await db.run(
    'INSERT INTO finance_transactions (id, type, amount, category, description, date, method, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, i.type, Math.round(i.amount * 100) / 100, i.category, i.description.trim().slice(0, 120), i.date, i.method, (i.notes ?? '').trim().slice(0, 300), nowIso()],
  );
  return id;
}
export async function deleteTransaction(id: string): Promise<void> {
  await db.run('DELETE FROM finance_transactions WHERE id = ?', [id]);
}
export async function listBudgets(): Promise<FinanceBudget[]> {
  const rows = await db.query<any>('SELECT id AS category, monthly_limit FROM finance_budgets');
  return rows.map((r) => ({ category: String(r.category), monthlyLimit: Number(r.monthly_limit) || 0 }));
}
export async function setBudget(category: string, limit: number): Promise<void> {
  if (!Number.isFinite(limit) || limit < 0) throw new Error('Limite inválido.');
  await db.run(
    'INSERT INTO finance_budgets (id, monthly_limit, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET monthly_limit = excluded.monthly_limit, updated_at = excluded.updated_at',
    [category, Math.round(limit * 100) / 100, nowIso()],
  );
}
export async function removeBudget(category: string): Promise<void> {
  await db.run('DELETE FROM finance_budgets WHERE id = ?', [category]);
}
export async function listGoals(): Promise<FinanceGoal[]> {
  const rows = await db.query<any>('SELECT * FROM finance_goals ORDER BY created_at DESC');
  return rows.map((r) => ({
    id: String(r.id), name: String(r.name), target: Number(r.target) || 0, saved: Number(r.saved) || 0,
    deadline: r.deadline ?? null, notes: String(r.notes ?? ''), createdAt: String(r.created_at),
  }));
}
export async function addGoal(i: { name: string; target: number; deadline?: string | null; notes?: string }): Promise<void> {
  if (!i.name.trim()) throw new Error('Dê um nome à meta.');
  if (!Number.isFinite(i.target) || i.target <= 0) throw new Error('Valor desejado deve ser maior que zero.');
  const ts = nowIso();
  await db.run(
    'INSERT INTO finance_goals (id, name, target, saved, deadline, notes, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?)',
    [createId(), i.name.trim().slice(0, 100), Math.round(i.target * 100) / 100, i.deadline || null, (i.notes ?? '').trim().slice(0, 300), ts, ts],
  );
}
export interface GoalMove {
  id: string;
  goalId: string;
  kind: 'deposit' | 'withdraw';
  amount: number;
  createdAt: string;
}

/** Valor que efetivamente sai do porquinho: nunca mais do que o guardado. */
export function clampWithdraw(amount: number, saved: number): number {
  const wanted = Math.abs(Number.isFinite(amount) ? amount : 0);
  const available = Math.max(0, Number.isFinite(saved) ? saved : 0);
  return Math.round(Math.min(wanted, available) * 100) / 100;
}

/**
 * Guarda (valor positivo) ou retira (valor negativo) do porquinho da meta.
 * O saldo nunca fica negativo e cada movimento fica registrado para conferir depois.
 * Devolve o valor efetivamente movimentado (0 quando a meta não existe ou não há saldo).
 */
export async function contributeGoal(id: string, amount: number): Promise<number> {
  if (!Number.isFinite(amount) || amount === 0) throw new Error('Informe um valor para guardar ou retirar.');
  const rows = await db.query<any>('SELECT saved FROM finance_goals WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return 0;
  const saved = Math.max(0, Number(rows[0].saved) || 0);
  const rounded = amount < 0 ? -clampWithdraw(amount, saved) : Math.round(amount * 100) / 100;
  if (rounded === 0) return 0;
  const next = Math.max(0, Math.round((saved + rounded) * 100) / 100);
  const ts = nowIso();
  await db.run(
    'INSERT INTO finance_goal_moves (id, goal_id, kind, amount, created_at) VALUES (?, ?, ?, ?, ?)',
    [createId(), id, rounded < 0 ? 'withdraw' : 'deposit', Math.abs(rounded), ts],
  );
  await db.run('UPDATE finance_goals SET saved = ?, updated_at = ? WHERE id = ?', [next, ts, id]);
  return rounded;
}

export async function listGoalMoves(goalId: string, limit = 8): Promise<GoalMove[]> {
  const rows = await db.query<any>(
    'SELECT * FROM finance_goal_moves WHERE goal_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?',
    [goalId, Math.max(1, Math.min(50, limit))],
  );
  return rows.map((r) => ({
    id: String(r.id), goalId: String(r.goal_id),
    kind: String(r.kind) === 'withdraw' ? 'withdraw' : 'deposit',
    amount: Number(r.amount) || 0, createdAt: String(r.created_at),
  }));
}

export async function deleteGoal(id: string): Promise<void> {
  await db.run('DELETE FROM finance_goal_moves WHERE goal_id = ?', [id]);
  await db.run('DELETE FROM finance_goals WHERE id = ?', [id]);
}

/* ============================ DESENVOLVIMENTO ============================ */

export type TrackStatus = 'planned' | 'active' | 'done';
export interface LearningStep { id: string; trackId: string; title: string; completed: boolean; sortOrder: number }
export interface LearningTrack {
  id: string; title: string; area: string; status: TrackStatus; notes: string; steps: LearningStep[]; totalMinutes: number;
}
export interface Skill { id: string; name: string; level: number; notes: string }
export const TRACK_STATUS_PT: Record<TrackStatus, string> = { planned: 'Planejada', active: 'Em andamento', done: 'Concluída' };

export async function listTracks(): Promise<LearningTrack[]> {
  const [tracks, steps, sessions] = await Promise.all([
    db.query<any>('SELECT * FROM learning_tracks ORDER BY created_at DESC'),
    db.query<any>('SELECT * FROM learning_steps ORDER BY sort_order ASC, created_at ASC'),
    db.query<any>('SELECT track_id, COALESCE(SUM(minutes), 0) AS total FROM learning_sessions GROUP BY track_id'),
  ]);
  const minutesByTrack = new Map(sessions.map((s) => [String(s.track_id), Number(s.total) || 0]));
  return tracks.map((t) => ({
    id: String(t.id), title: String(t.title), area: String(t.area ?? 'Programação'),
    status: (['planned', 'active', 'done'].includes(t.status) ? t.status : 'active') as TrackStatus,
    notes: String(t.notes ?? ''),
    steps: steps.filter((s) => String(s.track_id) === String(t.id)).map((s) => ({
      id: String(s.id), trackId: String(s.track_id), title: String(s.title), completed: Number(s.completed) === 1, sortOrder: Number(s.sort_order) || 0,
    })),
    totalMinutes: minutesByTrack.get(String(t.id)) ?? 0,
  }));
}
export async function createTrack(i: { title: string; area: string; notes?: string }): Promise<void> {
  if (!i.title.trim()) throw new Error('Informe o nome da trilha.');
  const ts = nowIso();
  await db.run('INSERT INTO learning_tracks (id, title, area, status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [createId(), i.title.trim().slice(0, 100), i.area, 'active', (i.notes ?? '').trim().slice(0, 500), ts, ts]);
}
export async function setTrackStatus(id: string, status: TrackStatus): Promise<void> {
  await db.run('UPDATE learning_tracks SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
}
export async function deleteTrack(id: string): Promise<void> {
  await db.run('DELETE FROM learning_tracks WHERE id = ?', [id]);
}
export async function addLearningStep(trackId: string, title: string): Promise<void> {
  if (!title.trim()) throw new Error('Informe a etapa.');
  const rows = await db.query<any>('SELECT COALESCE(MAX(sort_order), -1) AS m FROM learning_steps WHERE track_id = ?', [trackId]);
  const order = (Number(rows[0]?.m) || 0) + 1;
  await db.run('INSERT INTO learning_steps (id, track_id, title, completed, sort_order, created_at) VALUES (?, ?, ?, 0, ?, ?)',
    [createId(), trackId, title.trim().slice(0, 120), order, nowIso()]);
}
export async function toggleLearningStep(id: string): Promise<void> {
  await db.run('UPDATE learning_steps SET completed = CASE completed WHEN 1 THEN 0 ELSE 1 END WHERE id = ?', [id]);
}
export async function deleteLearningStep(id: string): Promise<void> {
  await db.run('DELETE FROM learning_steps WHERE id = ?', [id]);
}
export async function addLearningSession(trackId: string, minutes: number, date: string, notes = ''): Promise<void> {
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error('Informe os minutos estudados.');
  await db.run('INSERT INTO learning_sessions (id, track_id, minutes, date, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [createId(), trackId, Math.round(minutes), date, notes.trim().slice(0, 300), nowIso()]);
}
export async function listSkills(): Promise<Skill[]> {
  const rows = await db.query<any>('SELECT * FROM skills ORDER BY name ASC');
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), level: Math.max(1, Math.min(5, Number(r.level) || 1)), notes: String(r.notes ?? '') }));
}
export async function addSkill(name: string, level: number, notes = ''): Promise<void> {
  if (!name.trim()) throw new Error('Informe a habilidade.');
  const ts = nowIso();
  await db.run('INSERT INTO skills (id, name, level, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [createId(), name.trim().slice(0, 80), Math.max(1, Math.min(5, Math.round(level))), notes.trim().slice(0, 200), ts, ts]);
}
export async function updateSkillLevel(id: string, level: number): Promise<void> {
  await db.run('UPDATE skills SET level = ?, updated_at = ? WHERE id = ?', [Math.max(1, Math.min(5, Math.round(level))), nowIso(), id]);
}
export async function deleteSkill(id: string): Promise<void> {
  await db.run('DELETE FROM skills WHERE id = ?', [id]);
}

/* ================================ LAZER ================================ */

export type LeisureKind = 'jogo' | 'filme' | 'serie' | 'livro' | 'lugar' | 'atividade' | 'experiencia';
export type LeisureStatus = 'wishlist' | 'doing' | 'done';
export interface LeisureItem {
  id: string; title: string; kind: LeisureKind; status: LeisureStatus; rating: number | null; notes: string; link: string;
}
export const LEISURE_KIND_PT: Record<LeisureKind, string> = {
  jogo: 'Jogo', filme: 'Filme', serie: 'Série', livro: 'Livro', lugar: 'Lugar', atividade: 'Atividade', experiencia: 'Experiência',
};
export const LEISURE_STATUS_PT: Record<LeisureStatus, string> = { wishlist: 'Quero fazer', doing: 'Fazendo', done: 'Feito' };
const LEISURE_KINDS: LeisureKind[] = ['jogo', 'filme', 'serie', 'livro', 'lugar', 'atividade', 'experiencia'];

export async function listLeisure(): Promise<LeisureItem[]> {
  const rows = await db.query<any>('SELECT * FROM leisure_items ORDER BY CASE status WHEN \'doing\' THEN 0 WHEN \'wishlist\' THEN 1 ELSE 2 END, updated_at DESC');
  return rows.map((r) => ({
    id: String(r.id), title: String(r.title),
    kind: (LEISURE_KINDS.includes(r.kind) ? r.kind : 'atividade') as LeisureKind,
    status: (['wishlist', 'doing', 'done'].includes(r.status) ? r.status : 'wishlist') as LeisureStatus,
    rating: r.rating == null ? null : Number(r.rating), notes: String(r.notes ?? ''), link: String(r.link ?? ''),
  }));
}
export async function addLeisure(i: { title: string; kind: LeisureKind; notes?: string; link?: string }): Promise<void> {
  if (!i.title.trim()) throw new Error('Informe o nome da atividade.');
  const ts = nowIso();
  await db.run('INSERT INTO leisure_items (id, title, kind, status, rating, notes, link, created_at, updated_at) VALUES (?, ?, ?, \'wishlist\', NULL, ?, ?, ?, ?)',
    [createId(), i.title.trim().slice(0, 120), i.kind, (i.notes ?? '').trim().slice(0, 400), (i.link ?? '').trim().slice(0, 400), ts, ts]);
}
export async function setLeisureStatus(id: string, status: LeisureStatus): Promise<void> {
  await db.run('UPDATE leisure_items SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
}
export async function rateLeisure(id: string, rating: number | null): Promise<void> {
  await db.run('UPDATE leisure_items SET rating = ?, updated_at = ? WHERE id = ?', [rating, nowIso(), id]);
}
export async function deleteLeisure(id: string): Promise<void> {
  await db.run('DELETE FROM leisure_items WHERE id = ?', [id]);
}

/* ================================ DIÁRIO ================================ */

export const MOODS = ['tranquilo', 'feliz', 'animado', 'cansado', 'ansioso', 'triste', 'irritado'] as const;
export type Mood = typeof MOODS[number];
export interface JournalEntry {
  id: string; date: string; mood: string; energy: number; content: string; createdAt: string;
}

export async function listJournal(): Promise<JournalEntry[]> {
  const rows = await db.query<any>('SELECT * FROM journal_entries ORDER BY date DESC, created_at DESC');
  return rows.map((r) => ({
    id: String(r.id), date: String(r.date), mood: String(r.mood ?? 'tranquilo'),
    energy: Math.max(1, Math.min(5, Number(r.energy) || 3)), content: String(r.content ?? ''), createdAt: String(r.created_at),
  }));
}
export async function addJournal(i: { date: string; mood: string; energy: number; content: string }): Promise<void> {
  if (!i.content.trim()) throw new Error('Escreva algo no diário antes de salvar.');
  const ts = nowIso();
  await db.run('INSERT INTO journal_entries (id, date, mood, energy, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [createId(), i.date, i.mood, Math.max(1, Math.min(5, i.energy)), i.content.trim().slice(0, 4000), ts, ts]);
}
export async function deleteJournal(id: string): Promise<void> {
  await db.run('DELETE FROM journal_entries WHERE id = ?', [id]);
}
