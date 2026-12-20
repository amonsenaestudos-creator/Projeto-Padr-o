import { idbDelete, idbGet, idbKeys, idbSet } from '@/database/webStore';
import { createId } from '@/utils/date';

/**
 * Arquivos da biblioteca no IndexedDB (blobs), separados do SQLite.
 *
 * Limites explícitos para o app não virar uma armadilha de armazenamento:
 * - 25 MB por arquivo;
 * - 200 MB no total da biblioteca neste aparelho.
 * Os arquivos **não** entram no backup JSON (só os metadados). O usuário pode
 * baixar cada arquivo pela própria Biblioteca.
 */

const FILE_PREFIX = 'library:';
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 200 * 1024 * 1024;

export interface StoredFile {
  key: string;
  name: string;
  type: string;
  size: number;
}

export interface FileUsage { count: number; bytes: number }

function keyFor(id: string): string {
  return `${FILE_PREFIX}${id}`;
}

export async function fileUsage(): Promise<FileUsage> {
  const keys = await idbKeys(FILE_PREFIX);
  let bytes = 0;
  for (const key of keys) {
    const blob = await idbGet<Blob>(key);
    if (blob instanceof Blob) bytes += blob.size;
  }
  return { count: keys.length, bytes };
}

export async function putFile(file: File | Blob, name?: string): Promise<StoredFile> {
  const size = file.size;
  if (size <= 0) throw new Error('O arquivo está vazio.');
  if (size > MAX_FILE_BYTES) throw new Error('Arquivo maior que 25 MB. Escolha um menor ou guarde só o link.');
  const usage = await fileUsage();
  if (usage.bytes + size > MAX_TOTAL_BYTES) {
    throw new Error('A biblioteca chegou a 200 MB neste aparelho. Remova algo antes de adicionar outro arquivo.');
  }
  const id = createId();
  const stored: StoredFile = {
    key: keyFor(id),
    name: name ?? (file instanceof File ? file.name : 'arquivo'),
    type: file.type || 'application/octet-stream',
    size,
  };
  const ok = await idbSet(stored.key, file);
  if (!ok) throw new Error('Não foi possível guardar o arquivo neste navegador.');
  return stored;
}

export async function getFile(key: string | null | undefined): Promise<Blob | null> {
  if (!key) return null;
  const value = await idbGet<Blob>(key);
  return value instanceof Blob ? value : null;
}

export async function deleteFile(key: string | null | undefined): Promise<void> {
  if (!key) return;
  await idbDelete(key);
}

/** Abre um blob numa aba nova (visualizar/baixar). Lembre de revogar a URL. */
export function objectUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
