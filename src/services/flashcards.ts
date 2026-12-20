/**
 * Flashcards com repetição espaçada (SM-2 simplificado).
 *
 * Algoritmo documentado e determinístico — nada de "caixa preta":
 * - Cada cartão guarda facilidade (ease, começa em 2.5), intervalo em dias,
 *   número de repetições seguidas e quantas vezes foi esquecido (lapses).
 * - Notas: "de novo" (qualidade 1), "difícil" (3), "bom" (4), "fácil" (5).
 * - "De novo": repetições voltam a zero, o cartão fica para hoje, ease cai 0.2
 *   (mínimo 1.3) e o lapse é registrado.
 * - Acerto: ease = ease + (0.1 − (5−q) × (0.08 + (5−q) × 0.02)), limitado a 1.3–3.0.
 *   Intervalo: 1º acerto = 1 dia, 2º = 6 dias, depois arredonda(intervalo × ease);
 *   "fácil" aplica bônus de 1.3. O cartão seguinte vence em hoje + intervalo.
 * - O agendamento nunca marca um cartão como aprendido sem uma revisão real.
 */
import { db } from '@/database/database';
import type { ID } from '@/types';
import { addDaysISO } from './smartPlanner';
import { nowIso, todayISO } from '@/utils/date';
import { logActivity } from './history';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

const QUALITY: Record<ReviewRating, number> = { again: 1, hard: 3, good: 4, easy: 5 };
export const RATING_LABEL: Record<ReviewRating, string> = {
  again: 'De novo', hard: 'Difícil', good: 'Bom', easy: 'Fácil',
};

export interface Flashcard {
  id: ID;
  subjectId: ID | null;
  front: string;
  back: string;
  source: string;
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueDate: string;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardInput {
  front: string;
  back: string;
  subjectId?: ID | null;
  source?: string;
}

export interface SchedulerState {
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface Scheduled extends SchedulerState {
  dueDate: string;
  intervalLabel: string;
}

const MIN_EASE = 1.3;
const MAX_EASE = 3.0;

export function nextEase(ease: number, quality: number): number {
  const next = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  return Math.round(Math.min(MAX_EASE, Math.max(MIN_EASE, next)) * 100) / 100;
}

/** Função pura: calcula o próximo estado do cartão a partir da nota dada. */
export function scheduleReview(state: SchedulerState, rating: ReviewRating, today = todayISO()): Scheduled {
  const quality = QUALITY[rating];
  if (rating === 'again') {
    return {
      ease: Math.round(Math.max(MIN_EASE, state.ease - 0.2) * 100) / 100,
      intervalDays: 0,
      repetitions: 0,
      lapses: state.lapses + 1,
      dueDate: today,
      intervalLabel: 'hoje de novo',
    };
  }
  const ease = nextEase(state.ease, quality);
  const repetitions = state.repetitions + 1;
  let intervalDays: number;
  if (repetitions === 1) intervalDays = 1;
  else if (repetitions === 2) intervalDays = 6;
  else intervalDays = Math.max(1, Math.round(Math.max(1, state.intervalDays) * ease));
  if (rating === 'easy') intervalDays = Math.max(1, Math.round(intervalDays * 1.3));
  return {
    ease, intervalDays, repetitions, lapses: state.lapses,
    dueDate: addDaysISO(today, intervalDays),
    intervalLabel: describeInterval(intervalDays),
  };
}

export function describeInterval(days: number): string {
  if (days <= 0) return 'hoje de novo';
  if (days === 1) return 'amanhã';
  if (days < 30) return `em ${days} dias`;
  const months = Math.round(days / 30);
  return months <= 1 ? 'em 1 mês' : `em ${months} meses`;
}

function mapCard(row: any): Flashcard {
  return {
    id: String(row.id),
    subjectId: row.subject_id ? String(row.subject_id) : null,
    front: String(row.front ?? ''),
    back: String(row.back ?? ''),
    source: String(row.source ?? ''),
    ease: Number(row.ease ?? 2.5),
    intervalDays: Number(row.interval_days ?? 0),
    repetitions: Number(row.repetitions ?? 0),
    lapses: Number(row.lapses ?? 0),
    dueDate: String(row.due_date ?? todayISO()),
    lastReviewedAt: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

export async function listFlashcards(): Promise<Flashcard[]> {
  const rows = await db.query<any>('SELECT * FROM flashcards ORDER BY due_date ASC, created_at ASC');
  return rows.map(mapCard);
}

export async function listDueFlashcards(today = todayISO(), limit = 20): Promise<Flashcard[]> {
  const rows = await db.query<any>('SELECT * FROM flashcards WHERE due_date <= ? ORDER BY due_date ASC, created_at ASC LIMIT ?', [today, limit]);
  return rows.map(mapCard);
}

export async function createFlashcard(input: FlashcardInput): Promise<Flashcard> {
  const front = input.front.trim();
  const back = input.back.trim();
  if (!front) throw new Error('Escreva a frente do cartão.');
  if (!back) throw new Error('Escreva a resposta do cartão.');
  const id = crypto.randomUUID();
  const iso = nowIso();
  const today = todayISO();
  await db.run(
    'INSERT INTO flashcards (id, subject_id, front, back, source, ease, interval_days, repetitions, lapses, due_date, last_reviewed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 2.5, 0, 0, 0, ?, NULL, ?, ?)',
    [id, input.subjectId ?? null, front, back, input.source?.trim() ?? '', today, iso, iso],
  );
  await logActivity('flashcard', id, 'created', `Cartão criado: ${front.slice(0, 60)}`);
  return { id, subjectId: input.subjectId ?? null, front, back, source: input.source?.trim() ?? '', ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0, dueDate: today, lastReviewedAt: null, createdAt: iso, updatedAt: iso };
}

export async function updateFlashcard(id: ID, input: FlashcardInput): Promise<void> {
  const front = input.front.trim();
  const back = input.back.trim();
  if (!front) throw new Error('Escreva a frente do cartão.');
  if (!back) throw new Error('Escreva a resposta do cartão.');
  await db.run(
    'UPDATE flashcards SET subject_id = ?, front = ?, back = ?, source = ?, updated_at = ? WHERE id = ?',
    [input.subjectId ?? null, front, back, input.source?.trim() ?? '', nowIso(), id],
  );
}

export async function deleteFlashcard(id: ID): Promise<void> {
  const rows = await db.query<any>('SELECT front FROM flashcards WHERE id = ? LIMIT 1', [id]);
  await db.run('DELETE FROM flashcard_reviews WHERE card_id = ?', [id]);
  await db.run('DELETE FROM flashcards WHERE id = ?', [id]);
  await logActivity('flashcard', id, 'deleted', `Cartão excluído: ${String(rows[0]?.front ?? id).slice(0, 60)}`);
}

/** Reinicia o agendamento sem apagar o conteúdo nem o histórico de revisões. */
export async function resetFlashcardProgress(id: ID): Promise<void> {
  await db.run(
    'UPDATE flashcards SET ease = 2.5, interval_days = 0, repetitions = 0, lapses = 0, due_date = ?, last_reviewed_at = NULL, updated_at = ? WHERE id = ?',
    [todayISO(), nowIso(), id],
  );
}

export interface ReviewResult {
  card: Flashcard;
  scheduled: Scheduled;
}

export async function reviewFlashcard(card: Flashcard, rating: ReviewRating, today = todayISO()): Promise<ReviewResult> {
  const scheduled = scheduleReview(card, rating, today);
  const iso = nowIso();
  await db.run(
    'INSERT INTO flashcard_reviews (id, card_id, reviewed_at, rating, previous_interval, next_interval, ease) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [crypto.randomUUID(), card.id, iso, rating, card.intervalDays, scheduled.intervalDays, scheduled.ease],
  );
  await db.run(
    'UPDATE flashcards SET ease = ?, interval_days = ?, repetitions = ?, lapses = ?, due_date = ?, last_reviewed_at = ?, updated_at = ? WHERE id = ?',
    [scheduled.ease, scheduled.intervalDays, scheduled.repetitions, scheduled.lapses, scheduled.dueDate, iso, iso, card.id],
  );
  await logActivity('flashcard', card.id, 'reviewed', `Cartão revisado (${RATING_LABEL[rating]}): ${card.front.slice(0, 60)}`);
  return {
    card: { ...card, ease: scheduled.ease, intervalDays: scheduled.intervalDays, repetitions: scheduled.repetitions, lapses: scheduled.lapses, dueDate: scheduled.dueDate, lastReviewedAt: iso, updatedAt: iso },
    scheduled,
  };
}

export interface FlashcardStats {
  total: number;
  dueToday: number;
  untouched: number;
  learned: number;
  reviews30d: number;
  retentionPct: number | null;
}

export async function getFlashcardStats(today = todayISO()): Promise<FlashcardStats> {
  const cards = await listFlashcards();
  const since = addDaysISO(today, -30);
  const reviews = await db.query<any>('SELECT rating FROM flashcard_reviews WHERE reviewed_at >= ?', [`${since}T00:00:00.000Z`]);
  const good = reviews.filter((r) => r.rating === 'good' || r.rating === 'easy').length;
  return {
    total: cards.length,
    dueToday: cards.filter((c) => c.dueDate <= today).length,
    untouched: cards.filter((c) => c.repetitions === 0).length,
    learned: cards.filter((c) => c.repetitions >= 3).length,
    reviews30d: reviews.length,
    retentionPct: reviews.length > 0 ? Math.round((good / reviews.length) * 100) : null,
  };
}
