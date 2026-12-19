/**
 * Armazenamento web em IndexedDB.
 *
 * Motivo: o banco sql.js era salvo como base64 no localStorage (~5 MB por
 * origem). Qualquer base um pouco maior estourava a cota e a escrita podia ser
 * perdida. Aqui guardamos o arquivo SQLite como binário e as fotos como blobs,
 * com muito mais espaço e sem o custo do base64.
 *
 * Se o navegador não tiver IndexedDB (modo privado antigo, por exemplo), tudo
 * retorna `false`/`null` e o chamador decide o fallback.
 */

export const WEB_STORE_DB = 'central_rotina_store';
export const WEB_STORE_VERSION = 1;
const KV_STORE = 'kv';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const request = indexedDB.open(WEB_STORE_DB, WEB_STORE_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(KV_STORE)) db.createObjectStore(KV_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function runRequest<T>(request: IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest | null,
  fallback: T,
  done?: (result: unknown) => T,
): Promise<T> {
  const db = await openDb();
  if (!db) return fallback;
  try {
    const tx = db.transaction(KV_STORE, mode);
    const request = action(tx.objectStore(KV_STORE));
    if (!request) {
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
      return fallback;
    }
    const result = await runRequest(request as IDBRequest);
    if (result === null) return fallback;
    return done ? done(result) : (result as unknown as T);
  } catch {
    return fallback;
  }
}

/** Lê um valor arbitrário (string, Uint8Array, Blob…). */
export function idbGet<T>(key: string): Promise<T | null> {
  return withStore<T | null>('readonly', (store) => store.get(key), null);
}

/** Grava um valor. Retorna false quando o IndexedDB não está disponível. */
export async function idbSet(key: string, value: unknown): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(KV_STORE, 'readwrite');
    tx.objectStore(KV_STORE).put(value, key);
    return await new Promise<boolean>((resolve) => {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function idbDelete(key: string): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(KV_STORE, 'readwrite');
    tx.objectStore(KV_STORE).delete(key);
    return await new Promise<boolean>((resolve) => {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

/** Lista as chaves com um prefixo (ex.: "photo:"). */
export async function idbKeys(prefix = ''): Promise<string[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction(KV_STORE, 'readonly');
    const request = tx.objectStore(KV_STORE).getAllKeys();
    const keys = await runRequest(request);
    if (!keys) return [];
    return (keys as IDBValidKey[]).map(String).filter((key) => key.startsWith(prefix));
  } catch {
    return [];
  }
}

export interface StorageEstimate {
  usage: number;
  quota: number;
  /** Percentual usado (0–100), quando conhecido. */
  pct: number | null;
  supported: boolean;
}

/** Uso de armazenamento da origem, quando o navegador informa. */
export async function estimateStorage(): Promise<StorageEstimate> {
  try {
    if (!navigator.storage?.estimate) return { usage: 0, quota: 0, pct: null, supported: false };
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota, pct: quota > 0 ? Math.round((usage / quota) * 100) : null, supported: true };
  } catch {
    return { usage: 0, quota: 0, pct: null, supported: false };
  }
}

/** Pede ao navegador para não despejar os dados (best effort). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
