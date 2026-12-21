import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import { deleteFile, downloadBlob, getFile, type StoredFile } from './fileStore';

/**
 * Biblioteca universal + segundo cérebro (versão web).
 *
 * Metadados ficam no SQLite e entram no backup; arquivos ficam no IndexedDB e
 * são baixados individualmente. Os vínculos (`item_links`) ligam um item da
 * biblioteca ou uma anotação a disciplina, projeto, tarefa, evento ou lazer.
 */

export type LibraryKind = 'link' | 'note' | 'file' | 'pdf' | 'image';
export type LibraryLinkTarget = 'task' | 'event' | 'subject' | 'project' | 'leisure' | 'assignment' | 'note';

export const LIBRARY_KIND_PT: Record<LibraryKind, string> = {
  link: 'Link',
  note: 'Anotação',
  file: 'Arquivo',
  pdf: 'PDF',
  image: 'Imagem',
};

export const LINK_TARGET_PT: Record<LibraryLinkTarget, string> = {
  task: 'Tarefa',
  event: 'Compromisso',
  subject: 'Disciplina',
  project: 'Projeto',
  leisure: 'Lazer',
  assignment: 'Trabalho',
  note: 'Anotação',
};

export interface LibraryItem {
  id: string;
  title: string;
  kind: LibraryKind;
  description: string;
  url: string;
  folder: string;
  tags: string[];
  favorite: boolean;
  fileKey: string | null;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemLink {
  id: string;
  itemId: string;
  itemType: 'library' | 'note';
  targetType: LibraryLinkTarget;
  targetId: string;
  targetLabel: string;
  createdAt: string;
}

export interface LibraryInput {
  title: string;
  kind: LibraryKind;
  description?: string;
  url?: string;
  folder?: string;
  tags?: string[];
  note?: string;
  favorite?: boolean;
  file?: { key: string; name: string; type: string; size: number };
}

const KIND_LABEL: LibraryKind[] = ['link', 'note', 'file', 'pdf', 'image'];

function safeTags(raw: unknown): string[] {
  try {
    const value = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

const mapItem = (row: any): LibraryItem => ({
  id: String(row.id),
  title: String(row.title),
  kind: KIND_LABEL.includes(row.kind) ? (row.kind as LibraryKind) : 'link',
  description: String(row.description ?? ''),
  url: String(row.url ?? ''),
  folder: String(row.folder ?? ''),
  tags: safeTags(row.tags),
  favorite: Number(row.favorite) === 1,
  fileKey: row.file_key ? String(row.file_key) : null,
  fileName: row.file_name ? String(row.file_name) : null,
  fileType: row.file_type ? String(row.file_type) : null,
  fileSize: row.file_size != null ? Number(row.file_size) : null,
  note: String(row.note ?? ''),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export function normalizeTags(input: string): string[] {
  return [...new Set(
    input.split(/[,;]/).map((tag) => tag.trim().toLowerCase()).filter((tag) => tag.length > 0 && tag.length <= 24),
  )].slice(0, 12);
}

export async function listLibrary(): Promise<LibraryItem[]> {
  const rows = await db.query<any>('SELECT * FROM library_items ORDER BY favorite DESC, updated_at DESC');
  return rows.map(mapItem);
}

export async function listFolders(): Promise<string[]> {
  const rows = await db.query<any>("SELECT DISTINCT folder FROM library_items WHERE folder <> '' ORDER BY folder COLLATE NOCASE");
  return rows.map((row) => String(row.folder));
}

function kindForFile(type: string, name: string): LibraryKind {
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) return 'pdf';
  return 'file';
}

export async function createLibraryItem(input: LibraryInput): Promise<string> {
  const title = input.title.trim();
  if (!title) throw new Error('Dê um nome ao item.');
  if (input.kind === 'link' && !input.url?.trim()) throw new Error('Cole o link ou escolha “Anotação”.');
  const id = createId();
  const ts = nowIso();
  const kind = input.file ? kindForFile(input.file.type, input.file.name) : input.kind;
  await db.run(
    `INSERT INTO library_items (id, title, kind, description, url, folder, tags, favorite, file_key, file_name, file_type, file_size, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, title.slice(0, 160), kind, (input.description ?? '').trim().slice(0, 600),
      (input.url ?? '').trim().slice(0, 800), (input.folder ?? '').trim().slice(0, 60),
      JSON.stringify(normalizeTags((input.tags ?? []).join(','))), input.favorite ? 1 : 0,
      input.file?.key ?? null, input.file?.name ?? null, input.file?.type ?? null, input.file?.size ?? null,
      (input.note ?? '').slice(0, 20_000), ts, ts,
    ],
  );
  return id;
}

export async function updateLibraryItem(id: string, input: Partial<LibraryInput>): Promise<void> {
  const rows = await db.query<any>('SELECT * FROM library_items WHERE id = ? LIMIT 1', [id]);
  const current = rows[0] ? mapItem(rows[0]) : null;
  if (!current) throw new Error('Item não encontrado.');
  const next = {
    title: input.title?.trim() || current.title,
    description: input.description ?? current.description,
    url: input.url ?? current.url,
    folder: input.folder ?? current.folder,
    tags: input.tags ? JSON.stringify(normalizeTags(input.tags.join(','))) : JSON.stringify(current.tags),
    note: input.note ?? current.note,
    favorite: input.favorite ?? current.favorite,
  };
  await db.run(
    'UPDATE library_items SET title = ?, description = ?, url = ?, folder = ?, tags = ?, note = ?, favorite = ?, updated_at = ? WHERE id = ?',
    [next.title.slice(0, 160), next.description.slice(0, 600), next.url.slice(0, 800), next.folder.slice(0, 60), next.tags, next.note.slice(0, 20_000), next.favorite ? 1 : 0, nowIso(), id],
  );
}

/**
 * Substitui o arquivo de um item (ex.: imagem editada salva por cima). O blob
 * novo já deve estar guardado em fileStore; o antigo só é apagado depois que o
 * banco aponta para o novo. Em caso de falha no banco, o chamador deve apagar o
 * blob novo.
 */
export async function replaceLibraryFile(itemId: string, file: StoredFile): Promise<void> {
  const rows = await db.query<any>('SELECT file_key FROM library_items WHERE id = ? LIMIT 1', [itemId]);
  if (!rows[0]) throw new Error('Item não encontrado.');
  const previousKey = rows[0].file_key ? String(rows[0].file_key) : null;
  const kind = kindForFile(file.type, file.name);
  await db.run(
    'UPDATE library_items SET file_key = ?, file_name = ?, file_type = ?, file_size = ?, kind = ?, updated_at = ? WHERE id = ?',
    [file.key, file.name, file.type, file.size, kind, nowIso(), itemId],
  );
  if (previousKey && previousKey !== file.key) await deleteFile(previousKey);
}

export async function toggleLibraryFavorite(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT favorite FROM library_items WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  await db.run('UPDATE library_items SET favorite = ?, updated_at = ? WHERE id = ?', [Number(rows[0].favorite) === 1 ? 0 : 1, nowIso(), id]);
}

/** Evento disparado sempre que um vínculo muda, para as telas recarregarem os backlinks. */
export const LINKS_CHANGED_EVENT = 'orbe:links-changed';

export function notifyLinksChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LINKS_CHANGED_EVENT));
}

export async function deleteLinksForItem(itemId: string, itemType: 'library' | 'note' = 'library'): Promise<void> {
  await db.run('DELETE FROM item_links WHERE item_type = ? AND item_id = ?', [itemType, itemId]);
}

export async function deleteLibraryItem(item: LibraryItem): Promise<void> {
  await deleteLinksForItem(item.id, 'library');
  await db.run('DELETE FROM library_items WHERE id = ?', [item.id]);
  await deleteFile(item.fileKey);
  notifyLinksChanged();
}

/** Baixa o arquivo do item (quando existir). */
export async function downloadLibraryFile(item: LibraryItem): Promise<void> {
  const blob = await getFile(item.fileKey);
  if (!blob) throw new Error('O arquivo não está mais neste aparelho.');
  downloadBlob(blob, item.fileName || item.title);
}

/** Abre o arquivo numa aba nova e devolve a URL para o chamador revogar. */
export async function openLibraryFile(item: LibraryItem): Promise<string> {
  const blob = await getFile(item.fileKey);
  if (!blob) throw new Error('O arquivo não está mais neste aparelho.');
  return URL.createObjectURL(blob);
}

/* ------------------------------- vínculos ------------------------------- */

const mapLink = (row: any): ItemLink => ({
  id: String(row.id),
  itemId: String(row.item_id),
  itemType: row.item_type === 'note' ? 'note' : 'library',
  targetType: String(row.target_type) as LibraryLinkTarget,
  targetId: String(row.target_id),
  targetLabel: String(row.target_label),
  createdAt: String(row.created_at),
});

export async function listLinks(itemId: string, itemType: 'library' | 'note' = 'library'): Promise<ItemLink[]> {
  const rows = await db.query<any>(
    'SELECT * FROM item_links WHERE item_id = ? AND item_type = ? ORDER BY created_at ASC',
    [itemId, itemType],
  );
  return rows.map(mapLink);
}

export async function addLink(input: { itemId: string; itemType?: 'library' | 'note'; targetType: LibraryLinkTarget; targetId: string; targetLabel: string }): Promise<void> {
  const exists = await db.query<any>(
    'SELECT id FROM item_links WHERE item_id = ? AND item_type = ? AND target_type = ? AND target_id = ? LIMIT 1',
    [input.itemId, input.itemType ?? 'library', input.targetType, input.targetId],
  );
  if (exists[0]) return;
  await db.run(
    'INSERT INTO item_links (id, item_id, item_type, target_type, target_id, target_label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [createId(), input.itemId, input.itemType ?? 'library', input.targetType, input.targetId, input.targetLabel.slice(0, 160), nowIso()],
  );
  notifyLinksChanged();
}

export async function removeLink(id: string): Promise<void> {
  await db.run('DELETE FROM item_links WHERE id = ?', [id]);
  notifyLinksChanged();
}

/** Todos os vínculos (para o grafo de conexões e diagnósticos). */
export async function listAllLinks(): Promise<ItemLink[]> {
  const rows = await db.query<any>('SELECT * FROM item_links ORDER BY created_at ASC');
  return rows.map(mapLink);
}

/** Itens (biblioteca + anotações) ligados a uma entidade. */
export async function linksForTarget(targetType: LibraryLinkTarget, targetId: string): Promise<ItemLink[]> {
  const rows = await db.query<any>(
    'SELECT * FROM item_links WHERE target_type = ? AND target_id = ? ORDER BY created_at DESC',
    [targetType, targetId],
  );
  return rows.map(mapLink);
}
