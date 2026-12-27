import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Pencil, PiggyBank as PiggyBankIcon, Plus, Trash2, X } from 'lucide-react';
import {
  addPiggyTransaction, allocateAmounts, createPiggyBank, deletePiggyBank, deletePiggyTransaction, listPiggyBanks,
  parsePercent, summarizePiggyBank, updatePiggyBank, validatePiggyInput,
  type PiggyBank, type PiggyInput, type PiggySummary,
} from '@/services/piggyBanks';
import { EXPENSE_CATEGORIES, catLabel } from '@/services/life';
import { cn, formatDateBR, todayISO } from '@/utils/date';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const parseMoney = (raw: string) => {
  const clean = raw.trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  if (!clean) return NaN;
  return Number(clean);
};

interface AllocDraft { key: number; category: string; percent: string }
interface BankForm {
  name: string;
  baseAmount: string;
  monthRef: string;
  recurring: boolean;
  allocations: AllocDraft[];
}

let draftKey = 0;
const newRow = (category = 'alimentacao', percent = ''): AllocDraft => ({ key: ++draftKey, category, percent });
const emptyForm = (): BankForm => ({ name: '', baseAmount: '', monthRef: todayISO().slice(0, 7), recurring: true, allocations: [newRow()] });

function parseAllocDrafts(rows: AllocDraft[]): Array<{ category: string; percent: number }> | null {
  const out: Array<{ category: string; percent: number }> = [];
  for (const row of rows) {
    const percent = parsePercent(row.percent);
    if (!Number.isFinite(percent)) return null;
    out.push({ category: row.category, percent });
  }
  return out;
}

/** Editor de porquinhos: cria, edita e exclui envelopes mensais com fatias percentuais. */
export function PiggyBanksPanel() {
  const [banks, setBanks] = useState<PiggyBank[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BankForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmBankId, setConfirmBankId] = useState<string | null>(null);
  const [showAllBanks, setShowAllBanks] = useState(false);

  const reload = useCallback(async () => {
    setBanks(await listPiggyBanks());
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listPiggyBanks();
        if (alive) setBanks(list);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Não foi possível carregar os porquinhos.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const openCreate = () => {
    setEditingId(null); setForm(emptyForm()); setFormOpen(true); setError(null); setNotice(null);
  };
  const openEdit = (bank: PiggyBank) => {
    setEditingId(bank.id);
    setForm({
      name: bank.name,
      baseAmount: String(bank.baseAmount).replace('.', ','),
      monthRef: bank.monthRef || todayISO().slice(0, 7),
      recurring: bank.recurring,
      allocations: bank.allocations.map((a) => newRow(a.category, String(a.percent).replace('.', ','))),
    });
    setFormOpen(true); setError(null); setNotice(null);
  };
  const closeForm = () => { setFormOpen(false); setEditingId(null); };

  const updateRow = (key: number, patch: Partial<AllocDraft>) => {
    setForm((prev) => ({ ...prev, allocations: prev.allocations.map((row) => (row.key === key ? { ...row, ...patch } : row)) }));
    setNotice(null);
  };
  const addRow = () => {
    setForm((prev) => {
      const used = new Set(prev.allocations.map((r) => r.category));
      const next = EXPENSE_CATEGORIES.find((c) => !used.has(c)) ?? 'outros';
      return { ...prev, allocations: [...prev.allocations, newRow(next)] };
    });
  };
  const removeRow = (key: number) => setForm((prev) => ({ ...prev, allocations: prev.allocations.filter((row) => row.key !== key) }));

  const baseValue = parseMoney(form.baseAmount);
  const parsedRows = useMemo(() => parseAllocDrafts(form.allocations), [form.allocations]);
  const percentSum = parsedRows?.reduce((acc, r) => acc + r.percent, 0) ?? 0;
  const preview = useMemo(() => {
    if (!parsedRows || !Number.isFinite(baseValue) || baseValue <= 0) return null;
    if (percentSum > 100 + 1e-6 || percentSum <= 0) return null;
    const validCategories = parsedRows.every((r) => (EXPENSE_CATEGORIES as readonly string[]).includes(r.category));
    const unique = new Set(parsedRows.map((r) => r.category)).size === parsedRows.length;
    if (!validCategories || !unique) return null;
    try {
      const amounts = allocateAmounts(baseValue, parsedRows);
      return rowsWithAmounts(form.allocations, amounts.slices, amounts.unallocated);
    } catch { return null; }
  }, [parsedRows, baseValue, percentSum, form.allocations]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null); setNotice(null);
    const allocations = parseAllocDrafts(form.allocations);
    if (!allocations) { setError('As porcentagens precisam ser números (ex.: 10 ou 12,5).'); return; }
    const input: PiggyInput = { name: form.name, baseAmount: baseValue, monthRef: form.monthRef, recurring: form.recurring, allocations };
    const validation = validatePiggyInput(input);
    if (validation) { setError(validation); return; }
    setSaving(true);
    try {
      if (editingId) {
        const removed = await updatePiggyBank(editingId, input);
        setNotice(removed > 0 ? `Porquinho atualizado. ${removed} gasto(s) de fatias removidas também saíram.` : 'Porquinho atualizado.');
      } else {
        await createPiggyBank(input);
        setNotice('Porquinho criado. Os gastos dele ficam separados do saldo geral.');
      }
      closeForm();
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o porquinho.');
    } finally {
      setSaving(false);
    }
  };

  const removeBank = async (id: string) => {
    setError(null);
    try {
      await deletePiggyBank(id);
      setConfirmBankId(null);
      setNotice('Porquinho excluído com as fatias e gastos dele.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o porquinho.');
    }
  };

  const totals = useMemo(() => {
    let base = 0, allocated = 0, unallocated = 0, spent = 0;
    for (const bank of banks) {
      const s = summarizePiggyBank(bank.baseAmount, bank.allocations, bank.transactions);
      base += s.baseAmount; allocated += s.allocated; unallocated += s.unallocated; spent += s.spent;
    }
    return { base, allocated, unallocated, spent };
  }, [banks]);

  const visibleBanks = showAllBanks ? banks : banks.slice(0, 4);

  return (
    <section className="space-y-4" aria-labelledby="piggy-banks-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="piggy-banks-title" className="flex items-center gap-2 text-base font-semibold">
            <PiggyBankIcon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Porquinhos por porcentagem
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--text-muted)]">
            Divida um valor mensal (ex.: R$ 200) em fatias por finalidade: 10% dízimo, 25% comida, 20% roupas. O que passa de 100% é bloqueado e o que sobra aparece como “não alocado”. Os gastos aqui não entram no saldo geral sem você lançar.
          </p>
        </div>
        <button type="button" className="btn-primary shrink-0" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> Novo porquinho</button>
      </div>

      {error && <p role="alert" className="rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2 text-sm text-[var(--danger)]">{error}</p>}
      {notice && <p role="status" className="text-sm text-[var(--ok)]">{notice}</p>}

      {banks.length > 0 && (
        <div className="piggy-hero" aria-label="Resumo dos porquinhos">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/70">Total reservado no mês</p>
              <p className="mt-1 text-3xl font-bold tracking-[-0.02em] tabular">{money(totals.base)}</p>
              <p className="mt-1 text-xs text-white/70">{money(totals.spent)} gastos de {money(totals.allocated)} alocados</p>
            </div>
            <div className="piggy-stat text-right">
              <p className="text-[11px]">Disponível nas fatias</p>
              <p className={cn('mt-0.5 text-lg font-semibold tabular', totals.spent > totals.allocated && 'text-rose-200')}>{money(totals.allocated - totals.spent)}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="piggy-stat"><p className="text-[11px]">Valor base somado</p><p className="mt-1 text-base font-semibold tabular">{money(totals.base)}</p></div>
            <div className="piggy-stat"><p className="text-[11px]">Alocado nas fatias</p><p className="mt-1 text-base font-semibold tabular">{money(totals.allocated)}</p></div>
            <div className="piggy-stat"><p className="text-[11px]">Não alocado</p><p className="mt-1 text-base font-semibold tabular">{money(totals.unallocated)}</p></div>
            <div className="piggy-stat"><p className="text-[11px]">Gasto nas fatias</p><p className={cn('mt-1 text-base font-semibold tabular', totals.spent > totals.allocated && 'text-rose-200')}>{money(totals.spent)}</p></div>
          </div>
        </div>
      )}

      {formOpen && (
        <form onSubmit={(e) => void submit(e)} className="card space-y-4 p-5" aria-label={editingId ? 'Editar porquinho' : 'Novo porquinho'}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="section-title">{editingId ? 'Edição' : 'Novo porquinho'}</p>
              <h3 className="mt-1 text-base font-semibold">{editingId ? 'Ajustar valor, mês e fatias' : 'Valor do mês dividido por finalidade'}</h3>
            </div>
            <button type="button" className="btn-ghost !min-h-8 px-2 text-xs" onClick={closeForm}><X className="h-4 w-4" aria-hidden="true" /> Fechar</button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block sm:col-span-2">
              <span className="label">Nome *</span>
              <input className="input" maxLength={80} placeholder="Ex.: Pé-de-meia do mês" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </label>
            <label className="block">
              <span className="label">Valor base do mês (R$) *</span>
              <input className="input" inputMode="decimal" placeholder="Ex.: 200,00" value={form.baseAmount} onChange={(e) => setForm((p) => ({ ...p, baseAmount: e.target.value }))} />
            </label>
            <label className="block">
              <span className="label">Mês de referência</span>
              <input type="month" className="input" value={form.monthRef} onChange={(e) => setForm((p) => ({ ...p, monthRef: e.target.value }))} />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={form.recurring} onChange={(e) => setForm((p) => ({ ...p, recurring: e.target.checked }))} />
            Repetir todo mês (o valor base é o mesmo; edite quando mudar)
          </label>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">Fatias por finalidade</p>
              <button type="button" className="btn-secondary !min-h-8 px-2.5 text-xs" onClick={addRow} disabled={form.allocations.length >= EXPENSE_CATEGORIES.length}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Adicionar fatia</button>
            </div>
            <div className="mt-2 space-y-2">
              {form.allocations.map((row, index) => (
                <div key={row.key} className="grid grid-cols-[1fr_110px_auto] items-end gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                  <label className="block">
                    <span className="label">Finalidade</span>
                    <select className="input !min-h-9 text-sm" aria-label={`Finalidade da fatia ${index + 1}`} value={row.category} onChange={(e) => updateRow(row.key, { category: e.target.value })}>
                      {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Porcentagem (%)</span>
                    <input className="input !min-h-9 text-sm tabular" inputMode="decimal" placeholder="0" aria-label={`Porcentagem da fatia ${index + 1}`} value={row.percent} onChange={(e) => updateRow(row.key, { percent: e.target.value })} />
                  </label>
                  <button type="button" className="icon-btn !h-9 !w-9 text-[var(--danger)]" onClick={() => removeRow(row.key)} aria-label={`Remover fatia ${index + 1}`} title="Remover fatia" disabled={form.allocations.length <= 1}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] p-3" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className={cn('font-medium', percentSum > 100 + 1e-6 && 'text-[var(--danger)]')}>Soma das porcentagens: {Math.round(percentSum * 100) / 100}%</span>
                <span className="text-xs text-[var(--text-muted)]">Máximo: 100%</span>
              </div>
              <div className="progress mt-2 !h-2" aria-hidden="true"><span className={cn(percentSum > 100 + 1e-6 && '!bg-[var(--danger)]')} style={{ width: `${Math.max(0, Math.min(100, percentSum))}%` }} /></div>
              {percentSum > 100 + 1e-6 && <p className="mt-1.5 text-xs text-[var(--danger)]">As porcentagens passam de 100%. Reduza antes de salvar.</p>}
              {preview ? (
                <div className="mt-2 space-y-1">
                  {preview.rows.map((row) => (
                    <div key={row.key} className="flex items-center justify-between gap-2 text-xs">
                      <span>{catLabel(row.category)} · {row.percent}%</span>
                      <span className="font-medium tabular">{money(row.amount)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-1.5 text-xs text-[var(--text-muted)]">
                    <span>Não alocado</span><span className="font-medium tabular">{money(preview.unallocated)}</span>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[var(--text-muted)]">Informe o valor base e as porcentagens para ver os valores em reais de cada fatia.</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn-primary" disabled={saving}><PiggyBankIcon className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar porquinho'}</button>
            <button type="button" className="btn-ghost" onClick={closeForm}>Cancelar</button>
            {editingId && <span className="text-[11px] text-[var(--text-muted)]">Tirar uma fatia remove também os gastos lançados nela.</span>}
          </div>
        </form>
      )}

      {loading && <p className="text-sm text-[var(--text-muted)]">Carregando porquinhos…</p>}
      {!loading && banks.length === 0 && !formOpen && (
        <div className="card p-6 text-center">
          <p className="text-sm font-semibold">Nenhum porquinho ainda</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">Crie um com o valor mensal que você quer dividir. Ex.: R$ 200 → 10% dízimo, 25% comida, 20% roupas, 45% não alocado.</p>
          <button type="button" className="btn-primary mt-3" onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" /> Criar primeiro porquinho</button>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {visibleBanks.map((bank) => (
          <PiggyBankCard
            key={bank.id}
            bank={bank}
            onChanged={reload}
            onEdit={() => openEdit(bank)}
            confirmDelete={confirmBankId === bank.id}
            onAskDelete={() => setConfirmBankId(bank.id)}
            onCancelDelete={() => setConfirmBankId(null)}
            onDelete={() => void removeBank(bank.id)}
            onError={(message) => { setError(message); setNotice(null); }}
            onNotice={(message) => { setNotice(message); setError(null); }}
          />
        ))}
      </div>
      {banks.length > 4 && (
        <button type="button" className="btn-ghost text-xs" onClick={() => setShowAllBanks((v) => !v)}>{showAllBanks ? 'Mostrar menos' : `Ver todos os porquinhos (${banks.length})`}</button>
      )}
    </section>
  );
}

function rowsWithAmounts(
  rows: AllocDraft[],
  slices: Array<{ category: string; percent: number; amount: number }>,
  unallocated: number,
): { rows: Array<{ key: number; category: string; percent: number; amount: number }>; unallocated: number } {
  const amountByCategory = new Map(slices.map((s) => [s.category, s.amount]));
  const out = rows.map((row) => {
    const percent = parsePercent(row.percent);
    return {
      key: row.key,
      category: row.category,
      percent: Number.isFinite(percent) ? percent : 0,
      amount: amountByCategory.get(row.category) ?? 0,
    };
  });
  return { rows: out, unallocated: Math.max(0, unallocated) };
}

function summarize(bank: PiggyBank): PiggySummary {
  return summarizePiggyBank(bank.baseAmount, bank.allocations, bank.transactions);
}

function PiggyBankCard({
  bank, onChanged, onEdit, confirmDelete, onAskDelete, onCancelDelete, onDelete, onError, onNotice,
}: {
  bank: PiggyBank;
  onChanged: () => Promise<void>;
  onEdit: () => void;
  confirmDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const summary = useMemo(() => summarize(bank), [bank]);
  const [expanded, setExpanded] = useState(false);
  const [allocationId, setAllocationId] = useState<string>(() => summary.slices[0]?.allocationId ?? bank.allocations[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showAllTx, setShowAllTx] = useState(false);

  useEffect(() => {
    if (!summary.slices.some((s) => s.allocationId === allocationId)) {
      setAllocationId(summary.slices[0]?.allocationId ?? '');
    }
  }, [summary.slices, allocationId]);

  const addTx = async (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    const value = parseMoney(amount);
    if (!description.trim()) { setLocalError('Descreva o gasto.'); return; }
    if (!Number.isFinite(value) || value <= 0) { setLocalError('Informe um valor maior que zero.'); return; }
    if (!allocationId) { setLocalError('Escolha a fatia.'); return; }
    setBusy(true);
    try {
      await addPiggyTransaction({ bankId: bank.id, allocationId, description, amount: value, date });
      setDescription(''); setAmount('');
      onNotice('Gasto registrado no porquinho (fora do saldo geral).');
      await onChanged();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Não foi possível registrar o gasto.');
    } finally {
      setBusy(false);
    }
  };

  const removeTx = async (id: string) => {
    setLocalError(null);
    try { await deletePiggyTransaction(id); onNotice('Gasto removido do porquinho.'); await onChanged(); }
    catch (err) { onError(err instanceof Error ? err.message : 'Não foi possível remover o gasto.'); }
  };

  const txList = showAllTx ? bank.transactions : bank.transactions.slice(0, 6);
  const allocationName = (id: string) => {
    const alloc = bank.allocations.find((a) => a.id === id);
    return alloc ? catLabel(alloc.category) : 'Fatia removida';
  };

  return (
    <article className="card p-5" aria-label={`Porquinho ${bank.name}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold">{bank.name}</h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {money(bank.baseAmount)} no mês{bank.monthRef ? ` · ${bank.monthRef.slice(5, 7)}/${bank.monthRef.slice(0, 4)}` : ''} · {bank.recurring ? 'repete todo mês' : 'só neste mês'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span
            className="relative mr-1 inline-flex h-11 w-11 items-center justify-center"
            role="img"
            aria-label={`${summary.percentSpent}% do porquinho usado`}
            title={`${summary.percentSpent}% usado`}
          >
            <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90" aria-hidden="true">
              <circle cx="22" cy="22" r="18" fill="none" stroke="var(--bg-muted)" strokeWidth="5" />
              <circle
                cx="22" cy="22" r="18" fill="none"
                stroke={summary.remaining < 0 ? 'var(--danger)' : summary.percentSpent >= 80 ? 'var(--warn)' : 'var(--accent)'}
                strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${Math.min(100, summary.percentSpent) * 1.131} 113.1`}
              />
            </svg>
            <span className="absolute text-[10px] font-semibold tabular">{Math.min(100, summary.percentSpent)}%</span>
          </span>
          <button type="button" className="icon-btn !h-8 !w-8" onClick={onEdit} aria-label={`Editar porquinho ${bank.name}`} title="Editar porquinho"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /></button>
          <button type="button" className="icon-btn !h-8 !w-8 text-[var(--danger)]" onClick={onAskDelete} aria-label={`Excluir porquinho ${bank.name}`} title="Excluir porquinho"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
      </div>

      {confirmDelete && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[10px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-2 text-xs">
          <span>Excluir “{bank.name}” com as fatias e {bank.transactions.length} gasto(s)? Não dá para desfazer.</span>
          <button type="button" className="btn-secondary !min-h-7 !px-2 !text-[11px]" onClick={onDelete}>Confirmar exclusão</button>
          <button type="button" className="btn-ghost !min-h-7 !px-2 !text-[11px]" onClick={onCancelDelete}>Cancelar</button>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {summary.slices.map((slice) => (
          <div key={slice.allocationId}>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-sm">
              <span className="font-medium">{catLabel(slice.category)} <span className="text-xs font-normal text-[var(--text-muted)]">({slice.percent}%)</span></span>
              <span className="text-xs tabular text-[var(--text-muted)]">{money(slice.spent)} de {money(slice.planned)}</span>
            </div>
            <div className="progress mt-1.5 !h-2" role="progressbar" aria-label={`Gasto em ${catLabel(slice.category)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, slice.percentUsed)}>
              <span className={cn(slice.status === 'over' && '!bg-[var(--danger)]', slice.status === 'warning' && '!bg-[var(--warn)]')} style={{ width: `${Math.min(100, Math.max(0, slice.percentUsed))}%` }} />
            </div>
            <p className={cn('mt-1 text-[11px]', slice.status === 'over' ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]')}>
              {slice.status === 'over' ? `Estourou ${money(Math.abs(slice.remaining))} (${slice.percentUsed}% da fatia)` : `Restam ${money(slice.remaining)} (${slice.percentUsed}% usado)`}
            </p>
          </div>
        ))}
        {summary.unallocated > 0 && (
          <p className="rounded-[10px] border border-dashed border-[var(--border)] px-2.5 py-2 text-xs text-[var(--text-muted)]">Não alocado: <strong className="text-[var(--text)]">{money(summary.unallocated)}</strong> — livre para outra finalidade.</p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
        <span className={cn('tabular', summary.remaining < 0 ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]')}>
          Gasto total: <strong className={cn(summary.remaining < 0 ? 'text-[var(--danger)]' : 'text-[var(--text)]')}>{money(summary.spent)}</strong> de {money(summary.baseAmount)} ({summary.percentSpent}%)
        </span>
        <button type="button" className="btn-secondary !min-h-8 px-2.5 text-xs" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden="true" /> {expanded ? 'Fechar gastos' : `Registrar gasto (${bank.transactions.length})`}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-3">
          <form onSubmit={(e) => void addTx(e)} className="grid gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Fatia</span>
              <select className="input !min-h-9 text-sm" value={allocationId} onChange={(e) => setAllocationId(e.target.value)} aria-label={`Fatia do gasto em ${bank.name}`}>
                {summary.slices.map((s) => <option key={s.allocationId} value={s.allocationId}>{catLabel(s.category)} ({s.percent}%)</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Valor (R$)</span>
              <input className="input !min-h-9 text-sm" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={`Valor do gasto em ${bank.name}`} />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Descrição</span>
              <input className="input !min-h-9 text-sm" maxLength={100} placeholder="Ex.: Mercado da semana" value={description} onChange={(e) => setDescription(e.target.value)} aria-label={`Descrição do gasto em ${bank.name}`} />
            </label>
            <label className="block">
              <span className="label">Data</span>
              <input type="date" className="input !min-h-9 text-sm" value={date} onChange={(e) => setDate(e.target.value)} aria-label={`Data do gasto em ${bank.name}`} />
            </label>
            <div className="flex items-end">
              <button type="submit" className="btn-primary w-full !min-h-9 text-xs" disabled={busy}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> {busy ? 'Salvando...' : 'Registrar gasto'}</button>
            </div>
          </form>
          {localError && <p role="alert" className="text-xs text-[var(--danger)]">{localError}</p>}
          {bank.transactions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nenhum gasto registrado neste porquinho ainda.</p>
          ) : (
            <ul className="space-y-1.5" aria-label={`Gastos do porquinho ${bank.name}`}>
              {txList.map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{tx.description}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{formatDateBR(tx.date)} · {allocationName(tx.allocationId)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-xs font-semibold tabular">{money(tx.amount)}</span>
                    <button type="button" className="icon-btn !h-7 !w-7 text-[var(--danger)]" onClick={() => void removeTx(tx.id)} aria-label={`Remover gasto ${tx.description}`} title="Remover gasto"><Trash2 className="h-3 w-3" aria-hidden="true" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {bank.transactions.length > 6 && (
            <button type="button" className="btn-ghost !min-h-8 px-2 text-xs" onClick={() => setShowAllTx((v) => !v)}>{showAllTx ? 'Mostrar menos' : `Ver todos os gastos (${bank.transactions.length})`}</button>
          )}
        </div>
      )}
    </article>
  );
}
