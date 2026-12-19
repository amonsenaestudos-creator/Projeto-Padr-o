/**
 * Busca de livros na Open Library (Internet Archive).
 *
 * Sem chave e com CORS liberado. Só o texto digitado é enviado — nada de dados
 * pessoais. Se a rede falhar, a busca simplesmente retorna vazio e o formulário
 * manual continua funcionando.
 */

export interface BookResult {
  key: string;
  title: string;
  authors: string[];
  year: number | null;
  coverUrl: string | null;
  pageUrl: string;
}

const COVER_BASE = 'https://covers.openlibrary.org/b/id';
const DOC_BASE = 'https://openlibrary.org';

export function buildSearchUrl(query: string, limit = 6): string {
  const params = new URLSearchParams({
    q: query.trim(),
    limit: String(Math.min(Math.max(limit, 1), 20)),
    fields: 'key,title,author_name,first_publish_year,cover_i',
  });
  return `https://openlibrary.org/search.json?${params.toString()}`;
}

function toYear(value: unknown): number | null {
  const year = Number(value);
  return Number.isInteger(year) && year > 0 && year < 3000 ? year : null;
}

/** Normaliza a resposta da Open Library descartando o que não serve. */
export function normalizeBooks(raw: unknown): BookResult[] {
  if (!raw || typeof raw !== 'object') return [];
  const docs = (raw as { docs?: unknown }).docs;
  if (!Array.isArray(docs)) return [];
  const books: BookResult[] = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== 'object') continue;
    const item = doc as Record<string, unknown>;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) continue;
    const authors = Array.isArray(item.author_name)
      ? item.author_name.filter((a): a is string => typeof a === 'string' && a.trim().length > 0).slice(0, 3)
      : [];
    const coverId = Number(item.cover_i);
    const key = typeof item.key === 'string' ? item.key : '';
    books.push({
      key,
      title,
      authors,
      year: toYear(item.first_publish_year),
      coverUrl: Number.isInteger(coverId) && coverId > 0 ? `${COVER_BASE}/${coverId}-M.jpg` : null,
      pageUrl: key ? `${DOC_BASE}${key}` : `https://openlibrary.org/search?q=${encodeURIComponent(title)}`,
    });
  }
  return books;
}

export async function searchBooks(query: string, signal?: AbortSignal): Promise<BookResult[]> {
  const term = query.trim();
  if (term.length < 2) return [];
  const response = await fetch(buildSearchUrl(term), { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Open Library respondeu ${response.status}.`);
  return normalizeBooks(await response.json());
}
