import { db } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';

/**
 * Guarda-roupa e looks.
 *
 * Guarda as peças (nome, categoria, cor, estação) e os looks montados com elas.
 * "Usar hoje" só registra a data e soma um uso — nada de clima, foto obrigatória
 * ou sugestão automática inventada.
 */

export const WARDROBE_CATEGORIES = [
  { value: 'parte_cima', label: 'Parte de cima' },
  { value: 'parte_baixo', label: 'Parte de baixo' },
  { value: 'vestido', label: 'Vestido ou conjunto' },
  { value: 'calcado', label: 'Calçado' },
  { value: 'casaco', label: 'Casaco' },
  { value: 'acessorio', label: 'Acessório' },
  { value: 'outros', label: 'Outros' },
] as const;

export type WardrobeCategory = (typeof WARDROBE_CATEGORIES)[number]['value'];

const CATEGORY_VALUES: string[] = WARDROBE_CATEGORIES.map((item) => item.value);

export const OUTFIT_OCCASIONS = [
  { value: 'dia a dia', label: 'Dia a dia' },
  { value: 'faculdade', label: 'Faculdade' },
  { value: 'trabalho', label: 'Trabalho' },
  { value: 'treino', label: 'Treino' },
  { value: 'sair', label: 'Sair' },
  { value: 'ocasiao', label: 'Ocasião especial' },
] as const;

export type OutfitOccasion = (typeof OUTFIT_OCCASIONS)[number]['value'];

const OCCASION_VALUES: string[] = OUTFIT_OCCASIONS.map((item) => item.value);

export interface WardrobeItem {
  id: string;
  name: string;
  category: WardrobeCategory;
  color: string;
  season: string;
  favorite: boolean;
  notes: string;
  /** Id da foto no armazenamento local (IndexedDB); vazio = sem foto. */
  photoId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Outfit {
  id: string;
  name: string;
  occasion: OutfitOccasion;
  notes: string;
  favorite: boolean;
  wearCount: number;
  lastWornOn: string | null;
  itemIds: string[];
  createdAt: string;
  updatedAt: string;
}

export function categoryLabel(value: string): string {
  return WARDROBE_CATEGORIES.find((item) => item.value === value)?.label ?? 'Outros';
}

export function occasionLabel(value: string): string {
  return OUTFIT_OCCASIONS.find((item) => item.value === value)?.label ?? 'Dia a dia';
}

/** Mantém só ids existentes, na ordem em que foram passados, sem repetir. */
export function cleanItemIds(ids: string[], validIds: Iterable<string>): string[] {
  const valid = new Set(validIds);
  const out: string[] = [];
  for (const id of ids) {
    if (valid.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Look mais usado entre os que já foram usados; null quando nenhum foi. */
export function mostWornOutfit(outfits: Array<Pick<Outfit, 'name' | 'wearCount'>>): { name: string; wearCount: number } | null {
  let best: { name: string; wearCount: number } | null = null;
  for (const outfit of outfits) {
    if (outfit.wearCount > 0 && (!best || outfit.wearCount > best.wearCount)) {
      best = { name: outfit.name, wearCount: outfit.wearCount };
    }
  }
  return best;
}

function toCategory(value: unknown): WardrobeCategory {
  return (CATEGORY_VALUES.includes(String(value)) ? String(value) : 'outros') as WardrobeCategory;
}

function toOccasion(value: unknown): OutfitOccasion {
  return (OCCASION_VALUES.includes(String(value)) ? String(value) : 'dia a dia') as OutfitOccasion;
}

const mapItem = (row: any): WardrobeItem => ({
  id: String(row.id),
  name: String(row.name),
  category: toCategory(row.category),
  color: String(row.color ?? ''),
  season: String(row.season ?? 'todas'),
  favorite: Number(row.favorite) === 1,
  notes: String(row.notes ?? ''),
  photoId: String(row.photo_id ?? ''),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export async function listWardrobeItems(): Promise<WardrobeItem[]> {
  const rows = await db.query<any>(
    'SELECT * FROM wardrobe_items ORDER BY favorite DESC, category ASC, name COLLATE NOCASE ASC',
  );
  return rows.map(mapItem);
}

export interface WardrobeItemInput { name: string; category?: string; color?: string; season?: string; notes?: string; photoId?: string }

export async function addWardrobeItem(input: WardrobeItemInput): Promise<string> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error('Dê um nome à peça.');
  const id = createId();
  const ts = nowIso();
  await db.run(
    'INSERT INTO wardrobe_items (id, name, category, color, season, favorite, notes, photo_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)',
    [id, name, toCategory(input.category), (input.color ?? '').trim().slice(0, 40), (input.season ?? 'todas').trim().slice(0, 30) || 'todas', (input.notes ?? '').trim().slice(0, 300), (input.photoId ?? '').trim().slice(0, 80), ts, ts],
  );
  return id;
}

/** Troca (ou remove, com string vazia) a foto de uma peça. */
export async function updateWardrobeItemPhoto(id: string, photoId: string): Promise<void> {
  await db.run('UPDATE wardrobe_items SET photo_id = ?, updated_at = ? WHERE id = ?', [photoId.trim().slice(0, 80), nowIso(), id]);
}

export async function toggleWardrobeFavorite(id: string): Promise<void> {
  await db.run(
    'UPDATE wardrobe_items SET favorite = CASE favorite WHEN 1 THEN 0 ELSE 1 END, updated_at = ? WHERE id = ?',
    [nowIso(), id],
  );
}

export async function deleteWardrobeItem(id: string): Promise<void> {
  await db.run('DELETE FROM outfit_items WHERE item_id = ?', [id]);
  await db.run('DELETE FROM wardrobe_items WHERE id = ?', [id]);
}

export async function listOutfits(): Promise<Outfit[]> {
  const [rows, links] = await Promise.all([
    db.query<any>('SELECT * FROM outfits ORDER BY favorite DESC, wear_count DESC, updated_at DESC'),
    db.query<any>('SELECT outfit_id, item_id FROM outfit_items ORDER BY created_at ASC'),
  ]);
  const byOutfit = new Map<string, string[]>();
  for (const link of links) {
    const outfitId = String(link.outfit_id);
    const list = byOutfit.get(outfitId) ?? [];
    list.push(String(link.item_id));
    byOutfit.set(outfitId, list);
  }
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    occasion: toOccasion(row.occasion),
    notes: String(row.notes ?? ''),
    favorite: Number(row.favorite) === 1,
    wearCount: Number(row.wear_count ?? 0),
    lastWornOn: row.last_worn_on ? String(row.last_worn_on) : null,
    itemIds: byOutfit.get(String(row.id)) ?? [],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
}

export interface OutfitInput { name: string; occasion?: string; notes?: string; itemIds: string[] }

export async function createOutfit(input: OutfitInput): Promise<string> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw new Error('Dê um nome ao look.');
  const items = await db.query<any>('SELECT id FROM wardrobe_items');
  const ids = cleanItemIds(input.itemIds, items.map((row) => String(row.id)));
  if (ids.length === 0) throw new Error('Escolha pelo menos uma peça para o look.');
  const id = createId();
  const ts = nowIso();
  await db.run(
    'INSERT INTO outfits (id, name, occasion, notes, favorite, wear_count, last_worn_on, created_at, updated_at) VALUES (?, ?, ?, ?, 0, 0, NULL, ?, ?)',
    [id, name, toOccasion(input.occasion), (input.notes ?? '').trim().slice(0, 300), ts, ts],
  );
  for (const itemId of ids) {
    await db.run('INSERT OR IGNORE INTO outfit_items (outfit_id, item_id, created_at) VALUES (?, ?, ?)', [id, itemId, ts]);
  }
  return id;
}

/** Troca as peças de um look pelas informadas (só ids que existem). */
export async function updateOutfitItems(outfitId: string, itemIds: string[]): Promise<void> {
  const items = await db.query<any>('SELECT id FROM wardrobe_items');
  const ids = cleanItemIds(itemIds, items.map((row) => String(row.id)));
  const ts = nowIso();
  await db.run('DELETE FROM outfit_items WHERE outfit_id = ?', [outfitId]);
  for (const itemId of ids) {
    await db.run('INSERT OR IGNORE INTO outfit_items (outfit_id, item_id, created_at) VALUES (?, ?, ?)', [outfitId, itemId, ts]);
  }
  await db.run('UPDATE outfits SET updated_at = ? WHERE id = ?', [ts, outfitId]);
}

export async function deleteOutfit(id: string): Promise<void> {
  await db.run('DELETE FROM outfit_items WHERE outfit_id = ?', [id]);
  await db.run('DELETE FROM outfits WHERE id = ?', [id]);
}

/** Registra que o look foi usado hoje (soma um uso e guarda a data local). */
export async function registerOutfitWear(id: string, date: string = todayISO()): Promise<boolean> {
  const rows = await db.query<any>('SELECT id FROM outfits WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return false;
  const ts = nowIso();
  await db.run(
    'UPDATE outfits SET wear_count = wear_count + 1, last_worn_on = ?, updated_at = ? WHERE id = ?',
    [date, ts, id],
  );
  return true;
}

/* ---------------------- Sugestao de look (pura, testavel) ---------------------- */

export interface OutfitSuggestion {
  occasion: OutfitOccasion;
  itemIds: string[];
  items: WardrobeItem[];
  /** Categorias que nao existem no guarda-roupa para esta ocasiao. */
  missingCategories: WardrobeCategory[];
  /** Sugestoes genericas para as lacunas; nunca fingem ser pecas cadastradas. */
  genericSuggestions: string[];
  /** Itens cadastrados que ficaram de fora (para variar na proxima sugestao). */
  unusedItemIds: string[];
}

const GENERIC_BY_CATEGORY: Record<WardrobeCategory, string> = {
  parte_cima: 'uma parte de cima básica (camiseta lisa ou camisa)',
  parte_baixo: 'uma parte de baixo neutra (calça ou shorts)',
  vestido: 'um vestido ou conjunto que você já goste',
  calcado: 'um calçado confortável para a ocasião',
  casaco: 'um casaco leve se o dia pedir',
  acessorio: 'um acessório simples (relógio, bolsa ou boné)',
  outros: 'uma peça extra que combine com o resto',
};

const OUTFIT_SLOTS: Record<OutfitOccasion, WardrobeCategory[][]> = {
  'dia a dia': [['parte_cima'], ['parte_baixo'], ['calcado']],
  faculdade: [['parte_cima'], ['parte_baixo'], ['calcado']],
  trabalho: [['parte_cima'], ['parte_baixo'], ['calcado']],
  treino: [['parte_cima'], ['parte_baixo'], ['calcado']],
  sair: [['parte_cima'], ['parte_baixo'], ['calcado'], ['acessorio']],
  // "ocasiao" e montada no suggestOutfit: vestido OU parte de cima + parte de baixo (nunca os dois).
  ocasiao: [['calcado'], ['acessorio']],
};

/**
 * Escolhe um look usando SOMENTE pecas cadastradas.
 *
 * - A ocasiao define os slots (ex.: ocasiao especial aceita vestido OU parte de cima + baixo).
 * - Quando nao existe peca para um slot, ele entra em `missingCategories`/`genericSuggestions`
 *   em vez de inventar uma peca como se estivesse no guarda-roupa.
 * - `options.rotation` muda a escolha entre pecas equivalentes (a tela usa a data ou um contador).
 */
export function suggestOutfit(
  items: WardrobeItem[],
  occasion: string,
  options: { rotation?: number; excludeItemIds?: string[] } = {},
): OutfitSuggestion {
  const occ = toOccasion(occasion);
  const excluded = new Set(options.excludeItemIds ?? []);
  const rotation = Math.max(0, Math.trunc(options.rotation ?? new Date().getDate()));
  const used = new Set<string>();
  const picked: WardrobeItem[] = [];
  const missing: WardrobeCategory[] = [];
  const generic: string[] = [];

  const pickFrom = (category: WardrobeCategory): WardrobeItem | null => {
    const pool = items
      .filter((item) => item.category === category && !used.has(item.id) && !excluded.has(item.id))
      .slice()
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, 'pt-BR'));
    if (pool.length === 0) return null;
    const chosen = pool[rotation % pool.length]!;
    used.add(chosen.id);
    return chosen;
  };

  const takeSlot = (slot: WardrobeCategory[]): boolean => {
    // Slots com alternativas (ex.: vestido OU parte de cima + baixo) tentam a primeira opcao
    // que estiver disponivel. "ocasiao" so usa o vestido quando ele existe.
    if (slot.length === 1) {
      const item = pickFrom(slot[0]!);
      if (item) { picked.push(item); return true; }
      missing.push(slot[0]!);
      return false;
    }
    for (const category of slot) {
      const item = pickFrom(category);
      if (item) { picked.push(item); return true; }
    }
    // Nenhuma alternativa cadastrada: sugere a primeira categoria como lacuna.
    missing.push(slot[0]!);
    return false;
  };

  if (occ === 'ocasiao') {
    const dress = pickFrom('vestido');
    if (dress) {
      picked.push(dress);
    } else {
      for (const category of ['parte_cima', 'parte_baixo'] as WardrobeCategory[]) {
        const item = pickFrom(category);
        if (item) picked.push(item);
        else missing.push(category);
      }
    }
    for (const slot of OUTFIT_SLOTS.ocasiao) takeSlot(slot);
  } else {
    for (const slot of OUTFIT_SLOTS[occ]) takeSlot(slot);
  }

  for (const category of missing) {
    const text = GENERIC_BY_CATEGORY[category];
    if (!generic.includes(text)) generic.push(text);
  }

  const unusedItemIds = items.filter((item) => !used.has(item.id)).map((item) => item.id);
  return { occasion: occ, itemIds: picked.map((item) => item.id), items: picked, missingCategories: missing, genericSuggestions: generic, unusedItemIds };
}

/** Nome livre para duplicar um look: "Nome (cópia)", "Nome (cópia 2)"... */
export function duplicateOutfitName(baseName: string, existingNames: Iterable<string>): string {
  const existing = new Set(Array.from(existingNames, (name) => name.trim().toLowerCase()));
  const base = `${baseName.trim().slice(0, 68)} (cópia)`;
  if (!existing.has(base.toLowerCase())) return base;
  for (let n = 2; n < 1000; n += 1) {
    const candidate = `${baseName.trim().slice(0, 64)} (cópia ${n})`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
  }
  return base;
}

export async function toggleOutfitFavorite(id: string): Promise<void> {
  await db.run(
    'UPDATE outfits SET favorite = CASE favorite WHEN 1 THEN 0 ELSE 1 END, updated_at = ? WHERE id = ?',
    [nowIso(), id],
  );
}
