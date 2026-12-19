import { useState } from 'react';
import { BookOpen, Loader2, Search } from 'lucide-react';
import { searchBooks, type BookResult } from '@/services/openLibrary';

/**
 * Busca opcional de livros na Open Library para preencher nome, autor e link
 * sem digitar tudo. Aparece só quando o tipo escolhido é "Livro".
 */
interface Props {
  /** Chamado ao escolher um livro: preenche o formulário manual. */
  onPick: (book: BookResult) => void;
}

export function BookSearch({ onPick }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    if (query.trim().length < 2) { setError('Digite ao menos 2 letras.'); return; }
    setBusy(true); setError(null);
    try {
      const found = await searchBooks(query);
      setResults(found);
      if (found.length === 0) setError('Nenhum livro encontrado. Tente outro título ou autor.');
    } catch {
      setError('A Open Library não respondeu. Você pode digitar o livro manualmente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3 sm:col-span-full">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
          <BookOpen className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Buscar livro (Open Library)
        </p>
        <div className="flex flex-1 gap-2">
          <input
            className="input !min-h-9 !py-1.5 text-sm" maxLength={120}
            placeholder="Título ou autor — ex.: Torto Arado"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }}
            aria-label="Buscar livro por título ou autor"
          />
          <button type="button" className="btn-secondary shrink-0 !min-h-9 px-3 text-xs" onClick={() => void search()} disabled={busy}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Search className="h-3.5 w-3.5" aria-hidden="true" />} Buscar
          </button>
        </div>
      </div>

      {error && <p className="mt-2 text-[11px] text-[var(--text-muted)]" role="status">{error}</p>}

      {results && results.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {results.map((book) => (
            <li key={book.key || book.title} className="flex items-center gap-2 rounded-[11px] border border-[var(--border)] bg-[var(--bg-elev)] p-2">
              {book.coverUrl ? (
                <img src={book.coverUrl} alt="" className="h-12 w-8 shrink-0 rounded object-cover" loading="lazy" />
              ) : (
                <span className="flex h-12 w-8 shrink-0 items-center justify-center rounded bg-[var(--bg-muted)] text-[var(--text-soft)]"><BookOpen className="h-4 w-4" aria-hidden="true" /></span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{book.title}</p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {[book.authors.join(', '), book.year].filter(Boolean).join(' · ') || 'sem autor informado'}
                </p>
              </div>
              <button
                type="button" className="btn-ghost shrink-0 !min-h-8 px-2 text-[11px]"
                onClick={() => { onPick(book); setResults(null); setQuery(''); }}
              >
                Usar
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-2 text-[10.5px] leading-4 text-[var(--text-soft)]">
        Só o texto da busca é enviado para openlibrary.org. Escolher um livro preenche o nome e o link aqui — nada é salvo até você confirmar.
      </p>
    </div>
  );
}
