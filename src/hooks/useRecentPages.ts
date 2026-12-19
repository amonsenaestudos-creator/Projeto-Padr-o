import { useEffect, useState } from 'react';

const KEY = 'central-rotina:recent';
const LIMIT = 4;

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string').slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

/**
 * Últimos módulos visitados (acesso rápido no menu lateral e no menu).
 * Fica no localStorage: é preferência de navegação, não dado do usuário.
 */
export function useRecentPages(pathname: string) {
  const [recent, setRecent] = useState<string[]>(read);

  useEffect(() => {
    setRecent((previous) => {
      const next = [pathname, ...previous.filter((p) => p !== pathname)].slice(0, LIMIT);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* modo privado / storage cheio: ignora */
      }
      return next;
    });
  }, [pathname]);

  return { recent: recent.filter((p) => p !== pathname) };
}
