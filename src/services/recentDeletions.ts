/**
 * Lixeira local de exclusões recentes: guarda uma cópia dos registros
 * apagados por engano para permitir restauração na mesma sessão/aparelho.
 * Fica no localStorage (lista pequena) e nunca envia nada para fora.
 */
export interface RecentDeletionMap {
  task: unknown;
  event: unknown;
  note: unknown;
}

export type RecentDeletionKind = keyof RecentDeletionMap;

export interface RecentDeletion<K extends RecentDeletionKind = RecentDeletionKind> {
  id: string;
  kind: K;
  label: string;
  deletedAt: string;
  payload: RecentDeletionMap[K];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const RECENT_DELETIONS_KEY = 'central_rotina_recent_deletions_v1';
export const RECENT_DELETIONS_LIMIT = 8;

let memoryFallback: RecentDeletion[] = [];

function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* ambiente sem storage ou bloqueado */ }
  return null;
}

function readAll(storage: StorageLike | null | undefined = defaultStorage()): RecentDeletion[] {
  if (!storage) return [...memoryFallback];
  let raw: string | null;
  try {
    raw = storage.getItem(RECENT_DELETIONS_KEY);
  } catch {
    // Storage bloqueado: usa o que está em memória nesta sessão.
    return [...memoryFallback];
  }
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is RecentDeletion =>
      !!entry && typeof entry === 'object'
      && typeof (entry as RecentDeletion).id === 'string'
      && typeof (entry as RecentDeletion).label === 'string'
      && typeof (entry as RecentDeletion).kind === 'string'
      && 'payload' in (entry as RecentDeletion),
    );
  } catch {
    // Conteúdo corrompido no storage: começa vazio em vez de quebrar a tela.
    return [];
  }
}

function writeAll(entries: RecentDeletion[], storage: StorageLike | null | undefined = defaultStorage()): void {
  memoryFallback = entries.slice(0, RECENT_DELETIONS_LIMIT);
  if (!storage) return;
  try { storage.setItem(RECENT_DELETIONS_KEY, JSON.stringify(memoryFallback)); } catch { /* mantém em memória */ }
}

export function listRecentDeletions(storage?: StorageLike | null): RecentDeletion[] {
  return readAll(storage);
}

export function listRecentDeletionsOf<K extends RecentDeletionKind>(kind: K, storage?: StorageLike | null): Array<RecentDeletion<K>> {
  return readAll(storage).filter((e): e is RecentDeletion<K> => e.kind === kind);
}

/** Registra uma exclusão recente e devolve o id do registro de recuperação. */
export function recordRecentDeletion<K extends RecentDeletionKind>(
  entry: Omit<RecentDeletion<K>, 'id'> & { id?: string },
  storage?: StorageLike | null,
): RecentDeletion<K> {
  const all = readAll(storage);
  const created: RecentDeletion<K> = {
    ...entry,
    id: entry.id ?? `del_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  };
  const next: RecentDeletion[] = [created as RecentDeletion, ...all.filter((e) => !(e.kind === created.kind && e.id === created.id))];
  writeAll(next, storage);
  return created;
}

export function findRecentDeletion(id: string, storage?: StorageLike | null): RecentDeletion | null {
  return readAll(storage).find((e) => e.id === id) ?? null;
}

export function removeRecentDeletion(id: string, storage?: StorageLike | null): void {
  const all = readAll(storage);
  writeAll(all.filter((e) => e.id !== id), storage);
}

export function clearRecentDeletions(storage?: StorageLike | null): void {
  writeAll([], storage);
}

/** Para testes: limpa o fallback em memória. */
export function resetRecentDeletionsMemory(): void {
  memoryFallback = [];
}
