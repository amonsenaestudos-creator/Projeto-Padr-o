import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Pencil, Plus, ShoppingBasket, Trash2, Wallet, X } from 'lucide-react';
import {
  SHOPPING_CATEGORIES, SHOPPING_PRIORITIES, addShoppingItem, deleteShoppingItem, groupShoppingItems, listShoppingItems,
  markShoppingConverted, parseMeasure, shoppingCategoryLabel, shoppingDescription, shoppingPriorityLabel, shoppingSummary,
  toggleShoppingBought, updateShoppingItem,
  type ShoppingCategory, type ShoppingItem, type ShoppingPriority,
} from '@/services/selfCare';
import { addTransaction } from '@/services/life';
import { cn, formatDateBR, todayISO } from '@/utils/date';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Converte a categoria da lista na categoria de gasto de Financas (sem gravar sozinho). */
export function financeCategoryForShopping(category: string): string {
  switch (category) {
    case 'alimentacao': return 'alimentacao';
    case 'roupas': return 'vestuario';
    case 'saude':
    case 'higiene': return 'saude';
    case 'estudos': return 'educacao';
    default: return 'outros';
  }
}

interface ShopForm {
  name: string;
  quantity: string;
  category: ShoppingCategory;
  priority: ShoppingPriority;
  price: string;
  notes: string;
}

const emptyForm = (): ShopForm => ({ name: '', quantity: '', category: 'alimentacao', priority: 'media', price: '', notes: '' });

export function ShoppingListPanel() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<ShopForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [convertTarget, setConvertTarget] = useState<ShoppingItem | null>(null);
  const [showBought, setShowBought] = useState(true);

  const reload = useCallback(async () => {
    setItems(await listShoppingItems());
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listShoppingItems();
        if (alive) setItems(list);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Não foi possível carregar a lista de compras.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const update = (key: keyof ShopForm, value: string) => { setForm((prev) => ({ ...prev, [key]: value })); setNotice(null); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null); setNotice(null);
    const price = parseMeasure(form.price);
    if (Number.isNaN(price)) { setError('Preço estimado: informe um número válido ou deixe em branco.'); return; }
    const input = { name: form.name, quantity: form.quantity, category: form.category, priority: form.priority, estimatedPrice: price, notes: form.notes };
    setSaving(true);
    try {
      if (editingId) { await updateShoppingItem(editingId, input); setNotice('Item atualizado.'); }
      else { await addShoppingItem(input); setNotice('Item adicionado à lista.'); }
      setForm(emptyForm()); setEditingId(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o item.');
    } finally {
      setSaving(false);
    }
  };

  const edit = (item: ShoppingItem) => {
    setEditingId(item.id);
    setForm({
      name: item.name, quantity: item.quantity, category: item.category, priority: item.priority,
      price: item.estimatedPrice != null ? String(item.estimatedPrice).replace('.', ',') : '', notes: item.notes,
    });
    setError(null); setNotice(null);
  };

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setError(null); setNotice(null);
    try { await fn(); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : fallback); }
  };

  const convert = async (item: ShoppingItem) => {
    if (item.estimatedPrice == null || item.estimatedPrice <= 0) { setError('Informe um preço estimado antes de lançar em Finanças.'); return; }
    setError(null);
    try {
      await addTransaction({
        type: 'expense', amount: item.estimatedPrice, category: financeCategoryForShopping(item.category),
        description: shoppingDescription(item), date: todayISO(), method: 'pix', notes: 'Lançado a partir da lista de compras.',
      });
      await markShoppingConverted(item.id);
      setConvertTarget(null);
      setNotice(`Gasto de ${money(item.estimatedPrice)} lançado em Finanças.`);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível lançar o gasto em Finanças.');
    }
  };

  const groups = useMemo(() => groupShoppingItems(items), [items]);
  const bought = useMemo(() => items.filter((item) => item.bought), [items]);
  const summary = useMemo(() => shoppingSummary(items), [items]);

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Resumo da lista de compras">
        <div className="card p-4"><p className="text-xs text-[var(--text-muted)]">Para comprar</p><p className="mt-1.5 text-xl font-semibold tabular">{summary.pending}</p></div>
        <div className="card p-4"><p className="text-xs text-[var(--text-muted)]">Já comprados</p><p className="mt-1.5 text-xl font-semibold tabular">{summary.bought}</p></div>
        <div className="card p-4"><p className="text-xs text-[var(--text-muted)]">Estimado pendente</p><p className="mt-1.5 text-xl font-semibold tabular">{money(summary.estimatedPending)}</p></div>
        <div className="card p-4"><p className="text-xs text-[var(--text-muted)]">Estimado comprado</p><p className="mt-1.5 text-xl font-semibold tabular">{money(summary.estimatedBought)}</p></div>
      </section>

      {error && <p role="alert" className="rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2 text-sm text-[var(--danger)]">{error}</p>}
      {notice && <p role="status" className="text-sm text-[var(--ok)]">{notice}</p>}

      <section className="card p-5">
        <div className="flex items-center gap-2">
          <ShoppingBasket className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold">{editingId ? 'Editar item' : 'Adicionar à lista'}</h2>
        </div>
        <form onSubmit={(e) => void submit(e)} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block sm:col-span-2">
            <span className="label">Item *</span>
            <input className="input" maxLength={80} placeholder="Ex.: Sabonete" value={form.name} onChange={(e) => update('name', e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Quantidade</span>
            <input className="input" maxLength={20} placeholder="Ex.: 2 un." value={form.quantity} onChange={(e) => update('quantity', e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Categoria</span>
            <select className="input" value={form.category} onChange={(e) => update('category', e.target.value)}>
              {SHOPPING_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Prioridade</span>
            <select className="input" value={form.priority} onChange={(e) => update('priority', e.target.value)}>
              {SHOPPING_PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Preço estimado (R$)</span>
            <input className="input" inputMode="decimal" placeholder="Opcional" value={form.price} onChange={(e) => update('price', e.target.value)} />
          </label>
          <label className="block sm:col-span-2 lg:col-span-4">
            <span className="label">Observações</span>
            <input className="input" maxLength={300} placeholder="Marca, tamanho, onde comprar… (opcional)" value={form.notes} onChange={(e) => update('notes', e.target.value)} />
          </label>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
            <button type="submit" className="btn-primary" disabled={saving || !form.name.trim()}>
              <Plus className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Adicionar item'}
            </button>
            {editingId && (
              <button type="button" className="btn-secondary" onClick={() => { setEditingId(null); setForm(emptyForm()); }}>
                <X className="h-4 w-4" aria-hidden="true" /> Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      {loading && <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando lista…</p>}

      {!loading && items.length === 0 && (
        <section className="card p-8 text-center">
          <p className="text-base font-semibold">Lista vazia</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">Anote o que falta comprar, com quantidade e prioridade. Quando marcar como comprado, dá para lançar o gasto em Finanças com um clique e confirmação.</p>
        </section>
      )}

      {groups.map((group) => (
        <section key={group.category} className="card p-5" aria-label={`Comprar: ${group.label}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{group.label}</h2>
            <span className="badge badge-neutral">{group.items.length}</span>
          </div>
          <ul className="mt-3 space-y-2">
            {group.items.map((item) => <ShoppingRow key={item.id} item={item} confirmDeleteId={confirmDeleteId} setConfirmDeleteId={setConfirmDeleteId} onToggle={() => void run(async () => { await toggleShoppingBought(item.id); }, 'Não foi possível marcar o item.')} onDelete={() => void run(async () => { await deleteShoppingItem(item.id); setConfirmDeleteId(null); setNotice('Item removido da lista.'); }, 'Não foi possível remover o item.')} onEdit={() => edit(item)} />)}
          </ul>
        </section>
      ))}

      {bought.length > 0 && (
        <section className="card p-5" aria-label="Itens já comprados">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Comprados ({bought.length})</h2>
            <button type="button" className="btn-ghost !min-h-8 px-2 text-xs" aria-expanded={showBought} onClick={() => setShowBought((v) => !v)}>{showBought ? 'Ocultar' : 'Mostrar'}</button>
          </div>
          {showBought && (
            <ul className="mt-3 space-y-2">
              {bought.map((item) => (
                <li key={item.id} className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                  <ShoppingRow item={item} confirmDeleteId={confirmDeleteId} setConfirmDeleteId={setConfirmDeleteId} onToggle={() => void run(async () => { await toggleShoppingBought(item.id); setConvertTarget(null); }, 'Não foi possível desmarcar o item.')} onDelete={() => void run(async () => { await deleteShoppingItem(item.id); setConfirmDeleteId(null); setNotice('Item removido da lista.'); }, 'Não foi possível remover o item.')} onEdit={() => edit(item)} />
                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2">
                    {item.convertedAt ? (
                      <span className="badge badge-completed">Lançado em Finanças em {formatDateBR(item.convertedAt.slice(0, 10))}</span>
                    ) : item.estimatedPrice != null && item.estimatedPrice > 0 ? (
                      convertTarget?.id === item.id ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span>Lançar {money(item.estimatedPrice)} como gasto em Finanças?</span>
                          <button type="button" className="btn-primary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => void convert(item)}><Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Confirmar gasto</button>
                          <button type="button" className="btn-ghost !min-h-8 !px-2 !text-[11.5px]" onClick={() => setConvertTarget(null)}>Cancelar</button>
                        </div>
                      ) : (
                        <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => setConvertTarget(item)}><Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Lançar em Finanças</button>
                      )
                    ) : (
                      <span className="text-[11.5px] text-[var(--text-soft)]">Sem preço estimado — edite o item para poder lançar em Finanças.</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function ShoppingRow({
  item, confirmDeleteId, setConfirmDeleteId, onToggle, onDelete, onEdit,
}: {
  item: ShoppingItem;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  return (
    <div>
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={item.bought}
          aria-label={item.bought ? `Marcar ${item.name} como não comprado` : `Marcar ${item.name} como comprado`}
          onClick={onToggle}
          className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition', item.bought ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] hover:border-[var(--accent)]')}
        >
          {item.bought && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn('text-sm font-medium', item.bought && 'text-[var(--text-muted)] line-through')}>{item.name}{item.quantity ? ` · ${item.quantity}` : ''}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--text-muted)]">
            <span>{shoppingCategoryLabel(item.category)}</span>
            <span>· prioridade {shoppingPriorityLabel(item.priority)}</span>
            {item.estimatedPrice != null && <span>· {money(item.estimatedPrice)}</span>}
          </p>
          {item.notes && <p className="mt-1 text-[11.5px] leading-5 text-[var(--text-muted)]">{item.notes}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button type="button" className="icon-btn !h-8 !w-8" onClick={onEdit} aria-label={`Editar ${item.name}`} title="Editar"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>
          <button type="button" className="icon-btn !h-8 !w-8 text-[var(--danger)]" onClick={() => setConfirmDeleteId(item.id)} aria-label={`Remover ${item.name}`} title="Remover"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
      </div>
      {confirmDeleteId === item.id && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[10px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-2 text-xs">
          <span>Remover “{item.name}” da lista?</span>
          <button type="button" className="btn-secondary !min-h-7 !px-2 !text-[11px]" onClick={onDelete}>Confirmar remoção</button>
          <button type="button" className="btn-ghost !min-h-7 !px-2 !text-[11px]" onClick={() => setConfirmDeleteId(null)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}
