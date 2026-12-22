import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Dices, Gamepad2, Plus, Star, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  addLeisure, deleteLeisure, LEISURE_KIND_PT, LEISURE_STATUS_PT, listLeisure, rateLeisure, setLeisureStatus,
  type LeisureItem, type LeisureKind, type LeisureStatus,
} from '@/services/life';
import { cn } from '@/utils/date';
import { PageHeader } from '@/components/ui';
import { BookSearch } from '@/features/leisure/BookSearch';

const KINDS = Object.keys(LEISURE_KIND_PT) as LeisureKind[];
const FILTERS: Array<{ value: 'all' | LeisureStatus; label: string }> = [
  { value: 'all', label: 'Tudo' }, { value: 'wishlist', label: 'Quero fazer' }, { value: 'doing', label: 'Fazendo' }, { value: 'done', label: 'Feitos' },
];

export function LeisurePage() {
  const [items, setItems] = useState<LeisureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | LeisureStatus>('all');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<LeisureKind>('jogo');
  const [link, setLink] = useState('');
  const [picked, setPicked] = useState<LeisureItem | null>(null);

  const reload = useCallback(async () => {
    try { setItems(await listLeisure()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Erro ao carregar lazer.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Informe o nome da atividade.'); return; }
    setError(null);
    try { await addLeisure({ title, kind, link }); setTitle(''); setLink(''); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
  };

  const filtered = useMemo(() => filter === 'all' ? items : items.filter((i) => i.status === filter), [items, filter]);
  const wishlist = useMemo(() => items.filter((i) => i.status !== 'done'), [items]);

  const surprise = () => {
    if (wishlist.length === 0) { setPicked(null); setError('Adicione algo à lista "Quero fazer" para sortear.'); return; }
    setError(null);
    const next = wishlist[Math.floor(Math.random() * wishlist.length)] ?? null;
    setPicked(next);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tempo livre"
        title="Lazer"
        description="Jogos, filmes, livros, lugares e coisas para experimentar. Descansar também faz parte de se organizar."
      />

      <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
            <Gamepad2 className="h-4 w-4" aria-hidden="true" /> Pausa de dois minutos
          </p>
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
            Memória, reflexo e cálculo rodam no próprio aparelho, sem instalar nada. Os recordes ficam salvos.
          </p>
        </div>
        <Link to="/jogos" className="btn-secondary shrink-0">
          Jogar agora <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      <section className="card flex flex-col gap-3 border-[color-mix(in_srgb,var(--accent)_25%,var(--border))] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]"><Dices className="h-4 w-4" aria-hidden="true" /> Quando estiver sem nada para fazer</p>
          {picked ? (
            <p className="mt-1.5 text-base font-semibold">{picked.title} <span className="text-sm font-normal text-[var(--text-muted)]">• {LEISURE_KIND_PT[picked.kind]}</span></p>
          ) : (
            <p className="mt-1 text-sm text-[var(--text-muted)]">Toque para sortear uma ideia da sua lista de desejos.</p>
          )}
        </div>
        <button className="btn-primary shrink-0" onClick={surprise}><Dices className="h-4 w-4" aria-hidden="true" /> {picked ? 'Sortear outra' : 'Sortear ideia'}</button>
      </section>

      <form onSubmit={(e) => void add(e)} className="card grid gap-2 p-4 sm:grid-cols-[1fr_140px_1fr_auto]">
        <input className="input" placeholder="Ex.: Hollow Knight, filme, praia…" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Nome do item de lazer" maxLength={120} />
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value as LeisureKind)} aria-label="Tipo">{KINDS.map((k) => <option key={k} value={k}>{LEISURE_KIND_PT[k]}</option>)}</select>
        <input className="input" placeholder="Link (opcional)" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Link opcional" maxLength={400} />
        <button type="submit" className="btn-primary shrink-0"><Plus className="h-4 w-4" aria-hidden="true" /> Adicionar</button>
        {kind === 'livro' && (
          <BookSearch onPick={(book) => { setTitle(book.title.slice(0, 120)); setLink(book.pageUrl); }} />
        )}
      </form>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por status">
        {FILTERS.map((f) => (
          <button key={f.value} className={cn('chip !min-h-8 !px-3 !text-xs', filter === f.value && 'chip-active')} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
            {f.label}{f.value !== 'all' ? ` (${items.filter((i) => i.status === f.value).length})` : ''}
          </button>
        ))}
      </div>

      {!loading && filtered.length === 0 && (
        <div className="empty-state">
          <Gamepad2 className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">{items.length === 0 ? 'Sua lista de lazer está vazia' : 'Nada neste filtro'}</p>
          <p className="max-w-md text-sm text-[var(--text-muted)]">Adicione jogos, filmes, lugares ou atividades que você gosta. Nas férias ou depois da aula, é só abrir e escolher.</p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => (
          <article key={item.id} className={cn('card flex flex-col p-4', item.status === 'done' && 'opacity-80')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="badge badge-neutral">{LEISURE_KIND_PT[item.kind]}</span>
                <h2 className="mt-2 text-sm font-semibold leading-5">{item.title}</h2>
                {item.link && (
                  <a href={item.link} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs text-[var(--accent)] hover:underline">{item.link}</a>
                )}
              </div>
              <button className="icon-btn !h-8 !w-8 shrink-0" onClick={() => void deleteLeisure(item.id).then(reload)} aria-label={`Excluir ${item.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {(['wishlist', 'doing', 'done'] as LeisureStatus[]).map((s) => (
                <button
                  key={s}
                  className={cn('chip !min-h-8 !px-2.5 !text-[11px]', item.status === s && 'chip-active')}
                  aria-pressed={item.status === s}
                  onClick={() => void setLeisureStatus(item.id, s).then(reload)}
                >
                  {s === 'done' && item.status === 'done' && <Check className="h-3 w-3" aria-hidden="true" />} {LEISURE_STATUS_PT[s]}
                </button>
              ))}
            </div>

            {item.status === 'done' && (
              <div className="mt-3 flex items-center gap-1.5" aria-label="Sua avaliação">
                <span className="mr-1 text-[11px] text-[var(--text-muted)]">Nota:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => void rateLeisure(item.id, item.rating === n ? null : n).then(reload)} aria-label={`${n} de 5 para ${item.title}`} title={`${n}/5`}>
                    <Star className={cn('h-4 w-4', item.rating != null && n <= item.rating ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
