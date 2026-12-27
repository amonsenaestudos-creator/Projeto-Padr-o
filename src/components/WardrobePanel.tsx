import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera, Check, Copy, Footprints, Glasses, Heart, Layers, LayoutGrid, Loader2, Package, Plus, Search, Shirt, Sparkles, Trash2, X,
} from 'lucide-react';
import {
  OUTFIT_OCCASIONS, WARDROBE_CATEGORIES, categoryLabel, createOutfit, deleteOutfit, deleteWardrobeItem,
  listOutfits, listWardrobeItems, mostWornOutfit, occasionLabel, registerOutfitWear, toggleWardrobeFavorite,
  updateOutfitItems, type Outfit, type WardrobeItem,
} from '@/services/wardrobe';
import { addWardrobeItem, duplicateOutfitName, toggleOutfitFavorite } from '@/services/wardrobe';
import { PHOTO_STORAGE_HINT, deletePhoto, getPhotoUrl, savePhoto } from '@/services/photoStore';
import { OutfitSuggestion } from '@/features/selfcare/OutfitSuggestion';
import { cn, todayISO } from '@/utils/date';

type CategoryFilter = 'todas' | WardrobeItem['category'];

const CATEGORY_ICON: Record<string, typeof Shirt> = {
  parte_cima: Shirt,
  parte_baixo: Layers,
  vestido: Sparkles,
  calcado: Footprints,
  casaco: Shirt,
  acessorio: Glasses,
  outros: Package,
};

/** Miniatura da peça: foto local quando existe; senão, o ícone de camiseta. */
function WardrobeThumb({ photoId, name, large = false }: { photoId: string; name: string; large?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!photoId) { setUrl(null); return; }
    void getPhotoUrl(photoId).then((value) => { if (alive) setUrl(value); }).catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [photoId]);
  if (large) {
    return (
      <span className="wd-photo">
        {url
          ? <img src={url} alt={`Foto de ${name}`} />
          : (
            <span className="wd-photo-empty">
              <span><Shirt className="h-7 w-7" aria-hidden="true" /> Sem foto</span>
            </span>
          )}
      </span>
    );
  }
  if (url) {
    return <img src={url} alt={`Foto de ${name}`} className="wardrobe-photo h-12 w-12 shrink-0 rounded-[13px] border border-[var(--border)] object-cover" />;
  }
  return (
    <span className="wardrobe-photo flex h-12 w-12 shrink-0 items-center justify-center rounded-[13px] border border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-soft)]" aria-hidden="true">
      <Shirt className="h-4 w-4" />
    </span>
  );
}

/**
 * Guarda-roupa e looks (dentro do Glow Up).
 * Tudo vem do banco local: peças, looks montados com elas e a data do último uso.
 */
export function WardrobePanel() {
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<string>('parte_cima');
  const [itemColor, setItemColor] = useState('');
  const [itemPhotoId, setItemPhotoId] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [outfitName, setOutfitName] = useState('');
  const [outfitOccasion, setOutfitOccasion] = useState<string>('dia a dia');
  const [picked, setPicked] = useState<string[]>([]);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('todas');
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const reload = useCallback(async () => {
    const [nextItems, nextOutfits] = await Promise.all([listWardrobeItems(), listOutfits()]);
    setItems(nextItems);
    setOutfits(nextOutfits);
    setPicked((current) => current.filter((id) => nextItems.some((item) => item.id === id)));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [nextItems, nextOutfits] = await Promise.all([listWardrobeItems(), listOutfits()]);
        if (!alive) return;
        setItems(nextItems);
        setOutfits(nextOutfits);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Não foi possível carregar o guarda-roupa.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const itemNames = useMemo(() => new Map(items.map((item) => [item.id, item.name])), [items]);
  const topOutfit = useMemo(() => mostWornOutfit(outfits), [outfits]);
  const favoriteCount = useMemo(() => items.filter((item) => item.favorite).length, [items]);
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) counts[item.category] = (counts[item.category] ?? 0) + 1;
    return counts;
  }, [items]);

  const visibleItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'todas' && item.category !== categoryFilter) return false;
      if (onlyFavorites && !item.favorite) return false;
      if (!term) return true;
      return `${item.name} ${item.color} ${categoryLabel(item.category)}`.toLowerCase().includes(term);
    });
  }, [items, categoryFilter, onlyFavorites, query]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir a ação.');
    }
  };

  const pickPhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void run(async () => {
      setPhotoBusy(true);
      try {
        const meta = await savePhoto(file);
        const previous = itemPhotoId;
        setItemPhotoId(meta.id);
        if (previous) void deletePhoto(previous).catch(() => undefined);
        setNotice('Foto pronta. Ela é salva junto com a peça.');
      } finally {
        setPhotoBusy(false);
      }
    });
  };

  const clearPhoto = () => {
    const previous = itemPhotoId;
    setItemPhotoId('');
    if (previous) void deletePhoto(previous).catch(() => undefined);
  };

  const submitItem = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await addWardrobeItem({ name: itemName, category: itemCategory, color: itemColor, photoId: itemPhotoId });
      setItemName('');
      setItemColor('');
      setItemPhotoId('');
      setNotice('Peça adicionada ao guarda-roupa.');
      await reload();
    });
  };

  const submitOutfit = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await createOutfit({ name: outfitName, occasion: outfitOccasion, itemIds: picked });
      setOutfitName('');
      setPicked([]);
      setNotice('Look salvo.');
      await reload();
    });
  };

  const togglePicked = (id: string) => {
    setPicked((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  };

  return (
    <section className="wardrobe" aria-labelledby="wardrobe-title">
      <header className="wd-hero">
        <div className="wd-hero-top">
          <span className="wd-avatar" aria-hidden="true"><Shirt className="h-6 w-6" /></span>
          <div className="min-w-0">
            <h2 id="wardrobe-title" className="text-[17px] font-semibold leading-tight">Guarda-roupa</h2>
            <p className="mt-0.5 text-[12px] leading-5 text-[var(--text-muted)]">
              Suas peças, looks e o que você vestiu. Fica tudo neste aparelho.
            </p>
          </div>
        </div>
        <dl className="wd-stats">
          <div className="wd-stat"><dt>Peças</dt><dd>{items.length}</dd></div>
          <div className="wd-stat"><dt>Looks</dt><dd>{outfits.length}</dd></div>
          <div className="wd-stat"><dt>Favoritas</dt><dd>{favoriteCount}</dd></div>
        </dl>
      </header>

      {error && <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]">{error}</p>}
      {notice && <p role="status" className="text-xs text-[var(--ok)]">{notice}</p>}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando guarda-roupa…</p>
      ) : (
        <>
          <div className="wd-cats" role="group" aria-label="Filtrar peças por categoria">
            <button type="button" className="wd-cat" aria-pressed={categoryFilter === 'todas'} onClick={() => setCategoryFilter('todas')}>
              <span className="wd-cat-icon"><LayoutGrid className="h-5 w-5" aria-hidden="true" /></span>
              <span>Tudo</span>
              <span className="wd-cat-count">{items.length}</span>
            </button>
            {WARDROBE_CATEGORIES.map((category) => {
              const Icon = CATEGORY_ICON[category.value] ?? Shirt;
              return (
                <button
                  key={category.value}
                  type="button"
                  className="wd-cat"
                  aria-pressed={categoryFilter === category.value}
                  onClick={() => setCategoryFilter(category.value)}
                >
                  <span className="wd-cat-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span>{category.label}</span>
                  <span className="wd-cat-count">{categoryCounts[category.value] ?? 0}</span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] xl:items-start">
            {/* Peças */}
            <div className="space-y-3">
              <div className="wd-toolbar">
                <label className="wd-search">
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar peça ou cor"
                    aria-label="Buscar peça"
                  />
                </label>
                <button
                  type="button"
                  className={cn('chip !min-h-10 !px-3', onlyFavorites && 'chip-active')}
                  aria-pressed={onlyFavorites}
                  onClick={() => setOnlyFavorites((value) => !value)}
                >
                  <Heart className={cn('h-3.5 w-3.5', onlyFavorites && 'fill-current')} aria-hidden="true" /> Favoritas
                </button>
                <span className="text-[11px] text-[var(--text-soft)]">{visibleItems.length} de {items.length}</span>
              </div>

              <form onSubmit={submitItem} className="wd-form">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-soft)]">Nova peça</p>
                <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_0.8fr]">
                  <input className="input" placeholder="Ex.: Camiseta branca" maxLength={80} value={itemName} aria-label="Nome da peça" onChange={(e) => setItemName(e.target.value)} />
                  <select className="input" value={itemCategory} aria-label="Categoria da peça" onChange={(e) => setItemCategory(e.target.value)}>
                    {WARDROBE_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                  </select>
                  <input className="input" placeholder="Cor" maxLength={40} value={itemColor} aria-label="Cor da peça" onChange={(e) => setItemColor(e.target.value)} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={cn('btn-secondary cursor-pointer !min-h-9 px-3 text-xs', photoBusy && 'pointer-events-none opacity-60')}>
                    {photoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                    {itemPhotoId ? 'Trocar foto' : 'Foto da peça (opcional)'}
                    <input type="file" accept="image/*" className="sr-only" onChange={pickPhoto} disabled={photoBusy} aria-label="Escolher foto da peça" />
                  </label>
                  {itemPhotoId && (
                    <>
                      <WardrobeThumb photoId={itemPhotoId} name="nova peça" />
                      <button type="button" className="btn-ghost !min-h-9 px-2 text-xs" onClick={clearPhoto}>
                        <X className="h-3.5 w-3.5" aria-hidden="true" /> Tirar foto
                      </button>
                    </>
                  )}
                  <button type="submit" className="btn-primary ml-auto !min-h-9 px-3 text-xs" disabled={!itemName.trim() || photoBusy}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> Adicionar
                  </button>
                </div>
                <p className="text-[10.5px] leading-4 text-[var(--text-soft)]">{PHOTO_STORAGE_HINT}</p>
              </form>

              {items.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-4 text-xs text-[var(--text-muted)]">
                  Nenhuma peça ainda. Comece pelas que você mais usa.
                </p>
              ) : visibleItems.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-4 text-xs text-[var(--text-muted)]">
                  Nenhuma peça combina com esse filtro. Ajuste a busca, a categoria ou as favoritas.
                </p>
              ) : (
                <ul className="wd-grid" aria-label="Peças do guarda-roupa">
                  {visibleItems.map((item) => (
                    <li key={item.id} className="wd-card">
                      <WardrobeThumb photoId={item.photoId} name={item.name} large />
                      <button
                        type="button"
                        className="wd-heart"
                        aria-pressed={item.favorite}
                        onClick={() => void run(async () => { await toggleWardrobeFavorite(item.id); await reload(); })}
                        aria-label={item.favorite ? `Remover ${item.name} das favoritas` : `Favoritar peça ${item.name}`}
                        title="Favorita"
                      >
                        <Heart className={cn('h-4 w-4', item.favorite && 'fill-current')} aria-hidden="true" />
                      </button>
                      <div className="wd-card-body">
                        <p className="wd-name">{item.name}</p>
                        <p className="wd-sub">{categoryLabel(item.category)}{item.color ? ` · ${item.color}` : ''}</p>
                      </div>
                      <div className="wd-card-foot">
                        <button
                          type="button"
                          className="icon-btn !h-7 !w-7 text-[var(--danger)]"
                          onClick={() => void run(async () => { await deleteWardrobeItem(item.id); if (item.photoId) void deletePhoto(item.photoId).catch(() => undefined); setNotice('Peça removida; ela saiu também dos looks.'); await reload(); })}
                          aria-label={`Remover peça ${item.name}`}
                          title="Remover peça"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Looks */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold">Looks ({outfits.length})</h3>
                {topOutfit && <span className="text-[11px] text-[var(--text-soft)]">Mais usado: {topOutfit.name} ({topOutfit.wearCount}x)</span>}
              </div>
              <form onSubmit={submitOutfit} className="space-y-2 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                <div className="grid gap-2 sm:grid-cols-[1.3fr_1fr]">
                  <input className="input" placeholder="Ex.: Look de aula" maxLength={80} value={outfitName} aria-label="Nome do look" onChange={(e) => setOutfitName(e.target.value)} />
                  <select className="input" value={outfitOccasion} aria-label="Ocasião do look" onChange={(e) => setOutfitOccasion(e.target.value)}>
                    {OUTFIT_OCCASIONS.map((occasion) => <option key={occasion.value} value={occasion.value}>{occasion.label}</option>)}
                  </select>
                </div>
                {items.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-muted)]">Adicione peças primeiro para montar um look.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Peças do novo look">
                    {items.map((item) => {
                      const active = picked.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={cn('chip !min-h-8 !px-2.5 !text-[11.5px]', active && 'chip-active')}
                          aria-pressed={active}
                          onClick={() => togglePicked(item.id)}
                        >
                          {item.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--text-soft)]">{picked.length} peça{picked.length === 1 ? '' : 's'} escolhida{picked.length === 1 ? '' : 's'}</span>
                  <button type="submit" className="btn-primary !min-h-9 px-3 text-xs" disabled={!outfitName.trim() || picked.length === 0}>
                    <Plus className="h-4 w-4" aria-hidden="true" /> Salvar look
                  </button>
                </div>
              </form>

              <OutfitSuggestion
                items={items}
                onCreate={async (input) => {
                  await run(async () => {
                    await createOutfit(input);
                    setNotice('Look sugerido salvo no guarda-roupa.');
                    await reload();
                  });
                }}
              />

              {outfits.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-4 text-xs text-[var(--text-muted)]">
                  Nenhum look salvo ainda. Escolha um nome, a ocasião e as peças acima.
                </p>
              ) : (
                <ul className="space-y-2">
                  {outfits.map((outfit) => (
                    <li key={outfit.id} className="wd-look">
                      <div className="wd-look-head">
                        <div className="min-w-0">
                          <p className="wd-look-name truncate">{outfit.name} <span className="badge badge-neutral ml-1">{occasionLabel(outfit.occasion)}</span></p>
                          <p className="wd-look-meta">
                            {outfit.wearCount === 0
                              ? 'Ainda não usado'
                              : `${outfit.wearCount} uso${outfit.wearCount === 1 ? '' : 's'}${outfit.lastWornOn ? ` · último em ${outfit.lastWornOn.split('-').reverse().join('/')}` : ''}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            className="icon-btn !h-8 !w-8"
                            onClick={() => void run(async () => { await toggleOutfitFavorite(outfit.id); await reload(); })}
                            aria-label={outfit.favorite ? `Remover look ${outfit.name} dos favoritos` : `Favoritar look ${outfit.name}`}
                            aria-pressed={outfit.favorite}
                            title="Favorito"
                          >
                            <Heart className={cn('h-4 w-4', outfit.favorite ? 'fill-[var(--danger)] text-[var(--danger)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="icon-btn !h-8 !w-8"
                            onClick={() => void run(async () => {
                              await createOutfit({ name: duplicateOutfitName(outfit.name, outfits.map((o) => o.name)), occasion: outfit.occasion, notes: outfit.notes, itemIds: outfit.itemIds });
                              setNotice('Look duplicado; ajuste as peças se quiser.');
                              await reload();
                            })}
                            aria-label={`Duplicar look ${outfit.name}`}
                            title="Duplicar look"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]"
                            onClick={() => void run(async () => { await registerOutfitWear(outfit.id, todayISO()); setNotice(`Look “${outfit.name}” marcado como usado hoje.`); await reload(); })}
                            aria-label={`Usar hoje o look ${outfit.name}`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Usar hoje
                          </button>
                          <button
                            type="button"
                            className="icon-btn !h-8 !w-8 text-[var(--danger)]"
                            onClick={() => void run(async () => { await deleteOutfit(outfit.id); setNotice('Look removido; as peças continuam no guarda-roupa.'); await reload(); })}
                            aria-label={`Excluir look ${outfit.name}`}
                            title="Excluir look"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Peças do look ${outfit.name}`}>
                        {items.map((item) => {
                          const active = outfit.itemIds.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              className={cn('chip !min-h-7 !px-2 !text-[11px]', active && 'chip-active')}
                              aria-pressed={active}
                              aria-label={`${active ? 'Tirar' : 'Colocar'} ${item.name} no look ${outfit.name}`}
                              onClick={() => void run(async () => {
                                const nextIds = active ? outfit.itemIds.filter((id) => id !== item.id) : [...outfit.itemIds, item.id];
                                await updateOutfitItems(outfit.id, nextIds);
                                await reload();
                              })}
                            >
                              {item.name}
                            </button>
                          );
                        })}
                      </div>
                      {outfit.itemIds.length === 0 && (
                        <p className="text-[11px] text-[var(--text-muted)]">Look sem peças: toque nas peças acima para incluir.</p>
                      )}
                      {outfit.itemIds.some((id) => !itemNames.has(id)) && (
                        <p className="text-[11px] text-[var(--text-soft)]">Algumas peças deste look foram removidas do guarda-roupa.</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
