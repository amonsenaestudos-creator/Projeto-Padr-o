import { db } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';

/**
 * Autocuidado: avaliacao fisica (registro pessoal) e lista de compras.
 *
 * Nada aqui faz diagnostico, meta automatica ou sugestao medica: sao apenas
 * numeros que a propria pessoa digitou, guardados no aparelho.
 */

export type BodyMetric = 'weight' | 'body_fat' | 'waist' | 'hip' | 'chest' | 'arm' | 'thigh';

export const BODY_METRICS: Array<{ value: BodyMetric; label: string; unit: string; min: number; max: number }> = [
  { value: 'weight', label: 'Peso', unit: 'kg', min: 20, max: 500 },
  { value: 'body_fat', label: 'Gordura corporal', unit: '%', min: 1, max: 75 },
  { value: 'waist', label: 'Cintura', unit: 'cm', min: 10, max: 300 },
  { value: 'hip', label: 'Quadril', unit: 'cm', min: 10, max: 300 },
  { value: 'chest', label: 'Peito', unit: 'cm', min: 10, max: 300 },
  { value: 'arm', label: 'Braço', unit: 'cm', min: 5, max: 100 },
  { value: 'thigh', label: 'Coxa', unit: 'cm', min: 5, max: 150 },
];

export interface BodyAssessment {
  id: string;
  measuredOn: string;
  weight: number | null;
  bodyFat: number | null;
  waist: number | null;
  hip: number | null;
  chest: number | null;
  arm: number | null;
  thigh: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type BodyValues = Partial<Record<BodyMetric, number | null>>;

export interface BodyAssessmentInput extends BodyValues {
  measuredOn: string;
  notes?: string;
}

/** Aceita "72,5" e "72.5"; vazio vira null; texto invalido vira NaN. */
export function parseMeasure(raw: string): number | null {
  const value = raw.trim().replace(',', '.');
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** Valida um registro de avaliacao fisica e devolve a primeira mensagem de erro ou null. */
export function validateBodyInput(input: BodyAssessmentInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.measuredOn)) return 'Informe a data da avaliação.';
  let filled = 0;
  for (const metric of BODY_METRICS) {
    const value = input[metric.value];
    if (value == null) continue;
    if (!Number.isFinite(value) || value <= 0) return `${metric.label} precisa ser um número maior que zero.`;
    if (value < metric.min || value > metric.max) return `${metric.label} deve ficar entre ${metric.min} e ${metric.max} ${metric.unit}.`;
    filled += 1;
  }
  if (filled === 0) return 'Preencha pelo menos uma medida (peso, cintura, quadril…).';
  return null;
}

/** Le a medida pelo nome da metrica (body_fat vira o campo bodyFat). */
export function bodyMetricValue(item: BodyAssessment, metric: BodyMetric): number | null {
  if (metric === 'body_fat') return item.bodyFat;
  const value = item[metric];
  return typeof value === 'number' ? value : null;
}

/** Serie de uma medida ao longo do tempo, em ordem crescente de data. */
export function metricSeries(list: BodyAssessment[], metric: BodyMetric): Array<{ date: string; value: number }> {
  return list
    .map((item) => ({ date: item.measuredOn, createdAt: item.createdAt, value: bodyMetricValue(item, metric) }))
    .filter((point): point is { date: string; createdAt: string; value: number } => typeof point.value === 'number')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((point) => ({ date: point.date, value: point.value }));
}

/** Variacao entre o primeiro e o ultimo registro de uma medida; null com menos de um valor. */
export function metricChange(list: BodyAssessment[], metric: BodyMetric): { first: number; last: number; delta: number } | null {
  const series = metricSeries(list, metric);
  if (series.length === 0) return null;
  const first = series[0]!.value;
  const last = series[series.length - 1]!.value;
  return { first, last, delta: Math.round((last - first) * 100) / 100 };
}

const mapBody = (row: any): BodyAssessment => ({
  id: String(row.id),
  measuredOn: String(row.measured_on),
  weight: row.weight == null ? null : Number(row.weight),
  bodyFat: row.body_fat == null ? null : Number(row.body_fat),
  waist: row.waist == null ? null : Number(row.waist),
  hip: row.hip == null ? null : Number(row.hip),
  chest: row.chest == null ? null : Number(row.chest),
  arm: row.arm == null ? null : Number(row.arm),
  thigh: row.thigh == null ? null : Number(row.thigh),
  notes: String(row.notes ?? ''),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export async function listBodyAssessments(): Promise<BodyAssessment[]> {
  const rows = await db.query<any>('SELECT * FROM body_assessments ORDER BY measured_on DESC, created_at DESC');
  return rows.map(mapBody);
}

function bodyValues(input: BodyAssessmentInput): Array<number | null> {
  return BODY_METRICS.map((metric) => {
    const value = input[metric.value];
    return value == null ? null : Math.round(value * 100) / 100;
  });
}

export async function addBodyAssessment(input: BodyAssessmentInput): Promise<string> {
  const error = validateBodyInput(input);
  if (error) throw new Error(error);
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO body_assessments (id, measured_on, weight, body_fat, waist, hip, chest, arm, thigh, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.measuredOn, ...bodyValues(input), (input.notes ?? '').trim().slice(0, 400), ts, ts],
  );
  return id;
}

export async function updateBodyAssessment(id: string, input: BodyAssessmentInput): Promise<void> {
  const error = validateBodyInput(input);
  if (error) throw new Error(error);
  await db.run(
    `UPDATE body_assessments SET measured_on = ?, weight = ?, body_fat = ?, waist = ?, hip = ?, chest = ?, arm = ?, thigh = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    [input.measuredOn, ...bodyValues(input), (input.notes ?? '').trim().slice(0, 400), nowIso(), id],
  );
}

export async function deleteBodyAssessment(id: string): Promise<void> {
  await db.run('DELETE FROM body_assessments WHERE id = ?', [id]);
}

/* ------------------------------ Lista de compras ------------------------------ */

export const SHOPPING_CATEGORIES = [
  { value: 'alimentacao', label: 'Alimentação' },
  { value: 'higiene', label: 'Higiene e cuidados' },
  { value: 'roupas', label: 'Roupas e acessórios' },
  { value: 'casa', label: 'Casa' },
  { value: 'estudos', label: 'Estudos e trabalho' },
  { value: 'saude', label: 'Saúde e farmácia' },
  { value: 'outros', label: 'Outros' },
] as const;

export type ShoppingCategory = (typeof SHOPPING_CATEGORIES)[number]['value'];

export const SHOPPING_PRIORITIES = [
  { value: 'alta', label: 'Alta' },
  { value: 'media', label: 'Média' },
  { value: 'baixa', label: 'Baixa' },
] as const;

export type ShoppingPriority = (typeof SHOPPING_PRIORITIES)[number]['value'];

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  category: ShoppingCategory;
  priority: ShoppingPriority;
  estimatedPrice: number | null;
  bought: boolean;
  boughtAt: string | null;
  convertedAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingInput {
  name: string;
  quantity?: string;
  category?: string;
  priority?: string;
  estimatedPrice?: number | null;
  notes?: string;
}

export function shoppingCategoryLabel(value: string): string {
  return SHOPPING_CATEGORIES.find((item) => item.value === value)?.label ?? 'Outros';
}

export function shoppingPriorityLabel(value: string): string {
  return SHOPPING_PRIORITIES.find((item) => item.value === value)?.label ?? 'Média';
}

/** Ordena por categoria, prioridade (alta primeiro) e nome. Comprados ficam por ultimo. */
export function sortShoppingItems(items: ShoppingItem[]): ShoppingItem[] {
  const weight: Record<string, number> = { alta: 0, media: 1, baixa: 2 };
  const catOrder = SHOPPING_CATEGORIES.map((c) => c.value as string);
  return items.slice().sort((a, b) => {
    if (a.bought !== b.bought) return a.bought ? 1 : -1;
    const cat = catOrder.indexOf(a.category) - catOrder.indexOf(b.category);
    if (cat !== 0) return cat;
    const pr = (weight[a.priority] ?? 1) - (weight[b.priority] ?? 1);
    if (pr !== 0) return pr;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

/** Agrupa por categoria mantendo a ordem canonica; categorias vazias ficam de fora. */
export function groupShoppingItems(items: ShoppingItem[]): Array<{ category: string; label: string; items: ShoppingItem[] }> {
  const sorted = sortShoppingItems(items);
  const groups: Array<{ category: string; label: string; items: ShoppingItem[] }> = [];
  for (const cat of SHOPPING_CATEGORIES) {
    const list = sorted.filter((item) => item.category === cat.value && !item.bought);
    if (list.length > 0) groups.push({ category: cat.value, label: cat.label, items: list });
  }
  return groups;
}

export function shoppingSummary(items: ShoppingItem[]): { total: number; pending: number; bought: number; estimatedPending: number; estimatedBought: number } {
  const pendingItems = items.filter((item) => !item.bought);
  const boughtItems = items.filter((item) => item.bought);
  const sum = (list: ShoppingItem[]) => Math.round(list.reduce((acc, item) => acc + (item.estimatedPrice ?? 0), 0) * 100) / 100;
  return {
    total: items.length,
    pending: pendingItems.length,
    bought: boughtItems.length,
    estimatedPending: sum(pendingItems),
    estimatedBought: sum(boughtItems),
  };
}

/** Normaliza e valida um item; devolve o erro como string ou o item limpo. */
export function normalizeShoppingInput(input: ShoppingInput): { error: string } | { value: { name: string; quantity: string; category: ShoppingCategory; priority: ShoppingPriority; estimatedPrice: number | null; notes: string } } {
  const name = input.name.trim().slice(0, 80);
  if (!name) return { error: 'Dê um nome ao item da lista.' };
  const catValues = SHOPPING_CATEGORIES.map((c) => c.value as string);
  const category = (catValues.includes(String(input.category)) ? String(input.category) : 'outros') as ShoppingCategory;
  const priority = (['alta', 'media', 'baixa'].includes(String(input.priority)) ? String(input.priority) : 'media') as ShoppingPriority;
  let estimatedPrice: number | null = null;
  if (input.estimatedPrice != null) {
    if (!Number.isFinite(input.estimatedPrice) || input.estimatedPrice < 0) return { error: 'O preço estimado não pode ser negativo.' };
    estimatedPrice = Math.round(input.estimatedPrice * 100) / 100;
  }
  return {
    value: {
      name,
      quantity: (input.quantity ?? '').trim().slice(0, 20),
      category,
      priority,
      estimatedPrice,
      notes: (input.notes ?? '').trim().slice(0, 300),
    },
  };
}

const mapShopping = (row: any): ShoppingItem => ({
  id: String(row.id),
  name: String(row.name),
  quantity: String(row.quantity ?? ''),
  category: (SHOPPING_CATEGORIES.some((c) => c.value === row.category) ? String(row.category) : 'outros') as ShoppingCategory,
  priority: (['alta', 'media', 'baixa'].includes(String(row.priority)) ? String(row.priority) : 'media') as ShoppingPriority,
  estimatedPrice: row.estimated_price == null ? null : Number(row.estimated_price),
  bought: Number(row.bought) === 1,
  boughtAt: row.bought_at ? String(row.bought_at) : null,
  convertedAt: row.converted_at ? String(row.converted_at) : null,
  notes: String(row.notes ?? ''),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export async function listShoppingItems(): Promise<ShoppingItem[]> {
  const rows = await db.query<any>('SELECT * FROM shopping_items ORDER BY created_at DESC');
  return sortShoppingItems(rows.map(mapShopping));
}

export async function addShoppingItem(input: ShoppingInput): Promise<string> {
  const parsed = normalizeShoppingInput(input);
  if ('error' in parsed) throw new Error(parsed.error);
  const v = parsed.value;
  const id = createId();
  const ts = nowIso();
  await db.run(
    `INSERT INTO shopping_items (id, name, quantity, category, priority, estimated_price, bought, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    [id, v.name, v.quantity, v.category, v.priority, v.estimatedPrice, v.notes, ts, ts],
  );
  return id;
}

export async function updateShoppingItem(id: string, input: ShoppingInput): Promise<void> {
  const parsed = normalizeShoppingInput(input);
  if ('error' in parsed) throw new Error(parsed.error);
  const v = parsed.value;
  await db.run(
    `UPDATE shopping_items SET name = ?, quantity = ?, category = ?, priority = ?, estimated_price = ?, notes = ?, updated_at = ? WHERE id = ?`,
    [v.name, v.quantity, v.category, v.priority, v.estimatedPrice, v.notes, nowIso(), id],
  );
}

export async function toggleShoppingBought(id: string): Promise<boolean> {
  const rows = await db.query<any>('SELECT bought FROM shopping_items WHERE id = ? LIMIT 1', [id]);
  const row = rows[0];
  if (!row) return false;
  const next = Number(row.bought) === 1 ? 0 : 1;
  const ts = nowIso();
  await db.run('UPDATE shopping_items SET bought = ?, bought_at = ?, updated_at = ? WHERE id = ?', [next, next ? ts : null, ts, id]);
  return next === 1;
}

export async function markShoppingConverted(id: string): Promise<void> {
  const ts = nowIso();
  await db.run('UPDATE shopping_items SET converted_at = ?, updated_at = ? WHERE id = ?', [ts, ts, id]);
}

export async function deleteShoppingItem(id: string): Promise<void> {
  await db.run('DELETE FROM shopping_items WHERE id = ?', [id]);
}

/** Sugestao de descricao para lancar em Financas (sem gravar nada). */
export function shoppingDescription(item: Pick<ShoppingItem, 'name' | 'quantity'>): string {
  const q = item.quantity.trim();
  return `${item.name}${q ? ` (${q})` : ''}`;
}

/** Data local de hoje, reexportada para os paineis nao dependerem de outro modulo. */
export const selfCareToday = (): string => todayISO();
