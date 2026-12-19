import { db } from '@/database/database';
import { createId, isValidISODate, nowIso, todayISO } from '@/utils/date';
import { deletePhoto } from './photoStore';

/**
 * Diário de cortes de cabelo: data, corte, barbeiro, preço, nota pessoal,
 * observações e foto. Serve para lembrar "como era o corte", repetir um visual
 * que funcionou e saber quando o próximo corte está atrasado.
 */

export interface GlowCut {
  id: string;
  date: string;
  cutId: string;
  title: string;
  barber: string;
  price: number | null;
  rating: number | null;
  notes: string;
  photoId: string | null;
  thumb: string;
  createdAt: string;
  updatedAt: string;
}

export interface GlowCutInput {
  date: string;
  cutId?: string;
  title?: string;
  barber?: string;
  price?: number | null;
  rating?: number | null;
  notes?: string;
  photoId?: string | null;
  thumb?: string;
}

function mapRow(row: any): GlowCut {
  return {
    id: String(row.id),
    date: String(row.date ?? '').slice(0, 10),
    cutId: String(row.cut_id ?? ''),
    title: String(row.title ?? ''),
    barber: String(row.barber ?? ''),
    price: row.price === null || row.price === undefined ? null : Number(row.price),
    rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
    notes: String(row.notes ?? ''),
    photoId: row.photo_id ? String(row.photo_id) : null,
    thumb: String(row.thumb ?? ''),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function validate(input: GlowCutInput): void {
  if (!isValidISODate(input.date)) throw new Error('Informe a data do corte.');
  if (input.date > todayISO()) throw new Error('A data do corte não pode estar no futuro.');
  if (input.rating !== undefined && input.rating !== null && (input.rating < 1 || input.rating > 5)) {
    throw new Error('A nota do corte vai de 1 a 5.');
  }
  if (input.price !== undefined && input.price !== null && (input.price < 0 || input.price > 100000)) {
    throw new Error('Preço inválido.');
  }
}

export async function listCuts(): Promise<GlowCut[]> {
  const rows = await db.query<any>('SELECT * FROM glowup_cuts ORDER BY date DESC, created_at DESC');
  return rows.map(mapRow);
}

export async function createCut(input: GlowCutInput): Promise<string> {
  validate(input);
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO glowup_cuts (id, date, cut_id, title, barber, price, rating, notes, photo_id, thumb, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, input.date, input.cutId ?? '', input.title?.trim() ?? '', input.barber?.trim() ?? '',
      input.price ?? null, input.rating ?? null, input.notes?.trim() ?? '',
      input.photoId ?? null, input.thumb ?? '', ts, ts,
    ],
  );
  return id;
}

export async function updateCut(id: string, input: GlowCutInput): Promise<void> {
  validate(input);
  const previous = await db.query<any>('SELECT photo_id FROM glowup_cuts WHERE id = ?', [id]);
  const oldPhoto = previous[0]?.photo_id ? String(previous[0].photo_id) : null;
  await db.run(
    `UPDATE glowup_cuts SET date = ?, cut_id = ?, title = ?, barber = ?, price = ?, rating = ?, notes = ?,
     photo_id = ?, thumb = ?, updated_at = ? WHERE id = ?`,
    [
      input.date, input.cutId ?? '', input.title?.trim() ?? '', input.barber?.trim() ?? '',
      input.price ?? null, input.rating ?? null, input.notes?.trim() ?? '',
      input.photoId ?? null, input.thumb ?? '', nowIso(), id,
    ],
  );
  if (oldPhoto && oldPhoto !== (input.photoId ?? null)) await deletePhoto(oldPhoto).catch(() => undefined);
}

export async function removeCut(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT photo_id FROM glowup_cuts WHERE id = ?', [id]);
  const photoId = rows[0]?.photo_id ? String(rows[0].photo_id) : null;
  await db.run('DELETE FROM glowup_cuts WHERE id = ?', [id]);
  if (photoId) await deletePhoto(photoId).catch(() => undefined);
}

export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/**
 * Intervalo sugerido entre cortes conforme a manutenção do visual:
 * baixa (social/buzz) dura mais; alta (americano/médio) pede retorno antes.
 */
export const CUT_INTERVAL_DAYS: Record<'baixa' | 'media' | 'alta', number> = {
  baixa: 35,
  media: 28,
  alta: 21,
};

export function suggestNextCutDate(lastDate: string | null, maintenance: 'baixa' | 'media' | 'alta' | null): string | null {
  if (!lastDate) return null;
  const interval = CUT_INTERVAL_DAYS[maintenance ?? 'media'];
  const base = new Date(`${lastDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  base.setDate(base.getDate() + interval);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
}

/** Corte mais frequente do histórico (para sugerir "repetir o de sempre"). */
export function mostFrequentCut(cuts: GlowCut[]): string | null {
  const counts = new Map<string, number>();
  for (const cut of cuts) {
    if (!cut.cutId) continue;
    counts.set(cut.cutId, (counts.get(cut.cutId) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [cutId, count] of counts) {
    if (count > bestCount) {
      best = cutId;
      bestCount = count;
    }
  }
  return best;
}

/** Média gasta por corte, quando houver preço registrado. */
export function averagePrice(cuts: GlowCut[]): number | null {
  const prices = cuts.map((c) => c.price).filter((p): p is number => typeof p === 'number' && p > 0);
  if (prices.length === 0) return null;
  return prices.reduce((sum, p) => sum + p, 0) / prices.length;
}
