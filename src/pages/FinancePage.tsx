import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, BookOpen, Bus, CircleDot, Gamepad2, Gift, HeartPulse, PiggyBank, Plus, Shirt, Smartphone,
  Target, Trash2, Utensils, Wallet,
} from 'lucide-react';
import {
  addGoal, addTransaction, catLabel, contributeGoal, deleteGoal, deleteTransaction, EXPENSE_CATEGORIES, INCOME_CATEGORIES,
  listBudgets, listGoalMoves, listGoals, listTransactions, METHOD_PT, removeBudget, setBudget,
  type FinanceBudget, type FinanceGoal, type FinanceTx, type GoalMove, type TxType,
} from '@/services/life';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { PageHeader } from '@/components/ui';
import { CurrencyCard } from '@/features/finance/CurrencyCard';
import { PiggyBanksPanel } from '@/features/finance/PiggyBanksPanel';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const parseMoney = (s: string) => Number(s.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''));

const CATEGORY_ICON: Record<string, typeof Wallet> = {
  alimentacao: Utensils, transporte: Bus, lazer: Gamepad2, tecnologia: Smartphone, vestuario: Shirt,
  saude: HeartPulse, educacao: BookOpen, mesada: Gift, presentes: Gift, outros: CircleDot,
};
/** Tom estável por categoria: mesma cor no ícone, na lista e no resumo. */
function categoryTone(category: string): { background: string; color: string } {
  let hue = 0;
  for (let i = 0; i < category.length; i += 1) hue = (hue * 31 + category.charCodeAt(i)) % 360;
  return {
    background: `color-mix(in srgb, hsl(${hue} 72% 55%) 18%, transparent)`,
    color: `hsl(${hue} 58% 42%)`,
  };
}
function CategoryIcon({ category, size = 'md' }: { category: string; size?: 'sm' | 'md' }) {
  const Icon = CATEGORY_ICON[category] ?? CircleDot;
  const tone = categoryTone(category);
  return (
    <span
      className={size === 'sm' ? 'money-tx-icon' : 'money-cat-icon'}
      style={tone}
      aria-hidden="true"
    >
      <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />
    </span>
  );
}

export function FinancePage() {
  const [txs, setTxs] = useState<FinanceTx[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [goals, setGoals] = useState<FinanceGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = todayISO();
  const monthKey = today.slice(0, 7);

  const reload = useCallback(async () => {
    try {
      const [t, b, g] = await Promise.all([listTransactions(), listBudgets(), listGoals()]);
      setTxs(t); setBudgets(b); setGoals(g);
    } catch (err) { setError(err instanceof Error ? err.message : 'Erro ao carregar finanças.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const [type, setType] = useState<TxType>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('alimentacao');
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState('pix');
  const [saving, setSaving] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const cats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const { income, expense, monthExpense } = useMemo(() => {
    let inc = 0, exp = 0, mExp = 0;
    for (const t of txs) {
      if (t.type === 'income') inc += t.amount;
      else { exp += t.amount; if (t.date.startsWith(monthKey)) mExp += t.amount; }
    }
    return { income: inc, expense: exp, monthExpense: mExp };
  }, [txs, monthKey]);
  const balance = income - expense;

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of txs) if (t.type === 'expense' && t.date.startsWith(monthKey)) map[t.category] = (map[t.category] ?? 0) + t.amount;
    return map;
  }, [txs, monthKey]);

  const submitTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseMoney(amount);
    if (!description.trim()) { setError('Descreva a movimentação.'); return; }
    if (!Number.isFinite(value) || value <= 0) { setError('Informe um valor válido.'); return; }
    setSaving(true); setError(null);
    try {
      await addTransaction({ type, amount: value, category, description, date: date || today, method });
      setDescription(''); setAmount('');
      await reload();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };

  const [budgetCat, setBudgetCat] = useState<string>('alimentacao');
  const [budgetLimit, setBudgetLimit] = useState('');
  const saveBudget = async () => {
    const limit = parseMoney(budgetLimit);
    if (!Number.isFinite(limit) || limit <= 0) { setError('Informe um limite válido para o orçamento.'); return; }
    setError(null);
    try { await setBudget(budgetCat, limit); setBudgetLimit(''); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar o orçamento.'); }
  };

  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const addGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseMoney(goalTarget);
    if (!goalName.trim() || !Number.isFinite(target) || target <= 0) { setError('Preencha o nome e o valor desejado da meta.'); return; }
    setError(null);
    try { await addGoal({ name: goalName, target, deadline: goalDeadline || null }); setGoalName(''); setGoalTarget(''); setGoalDeadline(''); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar a meta.'); }
  };

  const visibleTxs = showAll ? txs : txs.slice(0, 8);
  const descriptionRef = useRef<HTMLInputElement | null>(null);
  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const topCategories = useMemo(() => {
    const entries = Object.entries(spentByCategory).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, value]) => sum + value, 0);
    return entries.slice(0, 5).map(([category, value]) => ({
      category,
      value,
      share: total > 0 ? Math.round((value / total) * 100) : 0,
    }));
  }, [spentByCategory]);
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dinheiro"
        title="Finanças"
        description="Registre entradas e gastos manualmente. O saldo é sempre calculado pelas movimentações, sem número mágico e sem banco conectado."
      />

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-stretch" aria-label="Resumo financeiro">
        <div className="money-hero">
          <div className="money-hero-top">
            <div className="min-w-0">
              <p className="money-label">Saldo atual</p>
              <p className="money-balance">{money(balance)}</p>
              <span className="money-delta">
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                {savingsRate == null
                  ? 'Sem entradas registradas'
                  : income - expense < 0
                    ? 'Gastos acima do que entrou'
                    : `${savingsRate}% do que entrou ficou`}
              </span>
            </div>
            <span className="money-hero-chip">BRL</span>
          </div>

          <div className="money-pair">
            <div>
              <span>Recebido</span>
              <strong>+ {money(income)}</strong>
            </div>
            <div>
              <span>Gasto</span>
              <strong>− {money(expense)}</strong>
            </div>
          </div>

          <div className="money-actions" role="group" aria-label="Ações rápidas de finanças">
            <button type="button" className="money-action" onClick={() => { descriptionRef.current?.focus(); jumpTo('nova-movimentacao'); }}>
              <span className="money-action-icon"><Plus className="h-3.5 w-3.5" aria-hidden="true" /></span>
              Registrar
            </button>
            <button type="button" className="money-action" onClick={() => jumpTo('orcamento')}>
              <span className="money-action-icon"><PiggyBank className="h-3.5 w-3.5" aria-hidden="true" /></span>
              Orçamento
            </button>
            <button type="button" className="money-action" onClick={() => jumpTo('metas')}>
              <span className="money-action-icon"><Target className="h-3.5 w-3.5" aria-hidden="true" /></span>
              Metas
            </button>
            <button type="button" className="money-action" onClick={() => jumpTo('porquinhos')}>
              <span className="money-action-icon"><Wallet className="h-3.5 w-3.5" aria-hidden="true" /></span>
              Porquinhos
            </button>
          </div>
        </div>

        <section className="card p-5" aria-label="Gastos por categoria no mês">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="section-title">Gastos do mês</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-soft)]">Por categoria, do maior para o menor.</p>
            </div>
            <span className="badge badge-neutral tabular">{money(monthExpense)}</span>
          </div>
          {topCategories.length === 0 ? (
            <p className="mt-3 rounded-[14px] border border-dashed border-[var(--border)] px-3 py-4 text-xs text-[var(--text-muted)]">
              Nenhum gasto neste mês ainda. Quando registrar, as categorias aparecem aqui com a fatia de cada uma.
            </p>
          ) : (
            <ul className="mt-2">
              {topCategories.map((row) => (
                <li key={row.category} className="money-cat-row">
                  <CategoryIcon category={row.category} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[12.5px] font-medium">{catLabel(row.category)}</span>
                      <span className="shrink-0 text-[12px] font-semibold tabular">{money(row.value)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="progress !h-1.5 flex-1"><span style={{ width: `${Math.max(4, row.share)}%` }} /></div>
                      <span className="w-8 shrink-0 text-right text-[10.5px] text-[var(--text-soft)] tabular">{row.share}%</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>

      <CurrencyCard />

      {error && <p className="rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      <div className="grid gap-5 xl:grid-cols-[1fr_1.1fr]">
        <form id="nova-movimentacao" onSubmit={(e) => void submitTx(e)} className="card space-y-3 p-5">
          <div>
            <p className="section-title">Lançamento manual</p>
            <h2 className="mt-1 text-base font-semibold">Nova movimentação</h2>
          </div>
          <div className="flex gap-1.5" role="group" aria-label="Tipo de movimentação">
            <button type="button" className={cn('chip flex-1 justify-center !min-h-9', type === 'expense' && 'chip-active')} aria-pressed={type === 'expense'} onClick={() => { setType('expense'); setCategory('alimentacao'); }}>Gasto</button>
            <button type="button" className={cn('chip flex-1 justify-center !min-h-9', type === 'income' && 'chip-active')} aria-pressed={type === 'income'} onClick={() => { setType('income'); setCategory('mesada'); }}>Recebido</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="label">Descrição *</span><input ref={descriptionRef} className="input" maxLength={120} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={type === 'income' ? 'Ex.: Mesada de dezembro' : 'Ex.: Lanche na escola'} /></label>
            <label className="block"><span className="label">Valor (R$) *</span><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" /></label>
            <label className="block"><span className="label">Data</span><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="block"><span className="label">Categoria</span><select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>{cats.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</select></label>
            <label className="block"><span className="label">Forma de pagamento</span><select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(METHOD_PT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={saving}><Plus className="h-4 w-4" aria-hidden="true" /> {saving ? 'Salvando...' : 'Registrar movimentação'}</button>
        </form>

        <section id="movimentacoes" className="card p-5" aria-label="Últimas movimentações">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="section-title">Histórico</p>
              <h2 className="mt-1 text-base font-semibold">Últimas movimentações</h2>
            </div>
            <span className="badge badge-neutral tabular">{txs.length}</span>
          </div>
          {!loading && txs.length === 0 && <p className="mt-4 rounded-[14px] border border-dashed border-[var(--border)] px-3 py-4 text-sm text-[var(--text-muted)]">Nenhuma movimentação ainda. Registre a primeira ao lado para o resumo começar a fazer sentido.</p>}
          <div className="mt-3 space-y-2">
            {visibleTxs.map((t) => (
              <div key={t.id} className="money-tx">
                <CategoryIcon category={t.category} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{t.description}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{formatDateBR(t.date)} • {catLabel(t.category)} • {METHOD_PT[t.method] ?? t.method}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className={cn('text-[13px] font-semibold tabular', t.type === 'income' ? 'text-[var(--ok)]' : 'text-[var(--text)]')}>{t.type === 'income' ? '+' : '−'} {money(t.amount)}</span>
                  <button className="icon-btn !h-8 !w-8" onClick={() => void deleteTransaction(t.id).then(reload)} aria-label={`Excluir ${t.description}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                </div>
              </div>
            ))}
          </div>
          {txs.length > 8 && <button className="btn-ghost mt-2 text-xs" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Mostrar menos' : `Ver todas (${txs.length})`}</button>}
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section id="orcamento" className="card p-5" aria-label="Orçamento do mês">
          <div className="flex items-center gap-2"><PiggyBank className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /><h2 className="text-base font-semibold">Orçamento do mês</h2></div>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Defina um limite por categoria de gasto. O app avisa quando você passa de 80% do limite.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select className="input sm:flex-1" value={budgetCat} onChange={(e) => setBudgetCat(e.target.value)} aria-label="Categoria do orçamento">{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</select>
            <input className="input sm:w-36" inputMode="decimal" placeholder="Limite R$" value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} aria-label="Limite mensal" />
            <button className="btn-secondary shrink-0" onClick={() => void saveBudget()}>Salvar limite</button>
          </div>
          <div className="mt-4 space-y-3">
            {budgets.length === 0 && <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">Nenhum limite definido. Comece pelas categorias que você mais gasta.</p>}
            {budgets.map((b) => {
              const spent = spentByCategory[b.category] ?? 0;
              const pct = b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0;
              const remaining = b.monthlyLimit - spent;
              return (
                <div key={b.category}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{catLabel(b.category)}</span>
                    <span className="text-xs tabular text-[var(--text-muted)]">{money(spent)} de {money(b.monthlyLimit)}</span>
                  </div>
                  <div className="progress mt-1.5 !h-2"><span className={cn(pct > 100 && '!bg-[var(--danger)]', pct >= 80 && pct <= 100 && '!bg-[var(--warn,#d9a441)]')} style={{ width: `${Math.min(100, pct)}%` }} /></div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className={cn(remaining < 0 ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]')}>{remaining < 0 ? `Passou ${money(Math.abs(remaining))}` : `Ainda pode gastar ${money(remaining)}`}{pct >= 80 && pct <= 100 ? ' • perto do limite' : ''}</span>
                    <button className="text-[11px] text-[var(--text-muted)] hover:text-[var(--danger)] hover:underline" onClick={() => void removeBudget(b.category).then(reload)}>Remover</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section id="metas" className="card p-5" aria-label="Metas financeiras">
          <div className="flex items-center gap-2"><Target className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /><h2 className="text-base font-semibold">Metas financeiras</h2></div>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Junte dinheiro por objetivo (fone novo, curso, viagem) e registre cada aporte.</p>
          <form onSubmit={(e) => void addGoalSubmit(e)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_130px_150px_auto]">
            <input className="input" placeholder="Meta (ex.: Fone)" value={goalName} onChange={(e) => setGoalName(e.target.value)} aria-label="Nome da meta" />
            <input className="input" inputMode="decimal" placeholder="Valor R$" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} aria-label="Valor desejado" />
            <input type="date" className="input" value={goalDeadline} onChange={(e) => setGoalDeadline(e.target.value)} aria-label="Prazo da meta" />
            <button type="submit" className="btn-secondary shrink-0">Criar meta</button>
          </form>
          <div className="mt-4 space-y-3">
            {goals.length === 0 && <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">Nenhuma meta ainda. Uma meta pequena e concreta ajuda mais do que um número solto.</p>}
            {goals.map((g) => <GoalCard key={g.id} goal={g} onChanged={reload} />)}
          </div>
        </section>
      </div>

      <div id="porquinhos">
        <PiggyBanksPanel />
      </div>
    </div>
  );
}

function GoalCard({ goal, onChanged }: { goal: FinanceGoal; onChanged: () => Promise<void> }) {
  const [value, setValue] = useState('');
  const [moves, setMoves] = useState<GoalMove[]>([]);
  const [showMoves, setShowMoves] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pct = goal.target > 0 ? Math.min(100, Math.round((goal.saved / goal.target) * 100)) : 0;
  const done = goal.saved >= goal.target && goal.target > 0;

  useEffect(() => {
    let alive = true;
    void listGoalMoves(goal.id, 20).then((items) => { if (alive) setMoves(items); }).catch(() => { if (alive) setMoves([]); });
    return () => { alive = false; };
  }, [goal.id, goal.saved]);

  const move = async (sign: 1 | -1) => {
    const v = parseMoney(value);
    if (!Number.isFinite(v) || v <= 0) { setError('Informe um valor maior que zero.'); return; }
    setError(null);
    setBusy(true);
    try {
      const moved = await contributeGoal(goal.id, sign * v);
      if (moved === 0 && sign < 0) setError('Não há saldo guardado para retirar.');
      setValue('');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível movimentar a meta.');
    } finally {
      setBusy(false);
    }
  };
  const deleteGoalAndMoves = async () => {
    setError(null);
    try { await deleteGoal(goal.id); await onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível excluir a meta.'); }
  };

  const coverHue = (() => {
    let hue = 0;
    for (let i = 0; i < goal.name.length; i += 1) hue = (hue * 31 + goal.name.charCodeAt(i)) % 360;
    return hue;
  })();

  return (
    <div className="goal-card">
      <div
        className="goal-cover"
        style={{ '--goal-cover': `linear-gradient(135deg, hsl(${coverHue} 68% 52%), hsl(${(coverHue + 46) % 360} 70% 42%))` } as React.CSSProperties}
      >
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold">{goal.name}</p>
          <p className="mt-0.5 text-[10.5px] text-white/80">{goal.deadline ? `Até ${formatDateBR(goal.deadline)}` : 'Sem prazo definido'}</p>
        </div>
        <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold tabular">{done ? '100%' : `${pct}%`}</span>
      </div>
      <div className="goal-body">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-medium">
              {goal.name}
              {done && <span className="badge badge-completed ml-1">Concluída</span>}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {money(goal.saved)} de {money(goal.target)}
              {goal.deadline ? ` • até ${formatDateBR(goal.deadline)}` : ''}
            </p>
          </div>
          <button className="icon-btn !h-8 !w-8 shrink-0" onClick={() => void deleteGoalAndMoves()} aria-label={`Excluir meta ${goal.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
        <div className="progress mt-2 !h-2" role="progressbar" aria-label={`Progresso da meta ${goal.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done ? 100 : pct}><span style={{ width: `${pct}%` }} /></div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input className="input !min-h-9 min-w-0 flex-1 text-sm" inputMode="decimal" placeholder="Valor R$ (ex.: 20)" value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} aria-label={`Valor para guardar ou retirar em ${goal.name}`} />
          <button className="btn-secondary !min-h-9 shrink-0 text-xs" disabled={busy} onClick={() => void move(1)} aria-label={`Guardar em ${goal.name}`}><PiggyBank className="h-3.5 w-3.5" aria-hidden="true" /> Guardar</button>
          <button className="btn-secondary !min-h-9 shrink-0 text-xs" disabled={busy || goal.saved <= 0} onClick={() => void move(-1)} aria-label={`Retirar de ${goal.name}`}><ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" /> Retirar</button>
        </div>
        {error && <p role="alert" className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-[11px] text-[var(--text-muted)]">{pct}% da meta{goal.saved >= goal.target && goal.target > 0 ? ', você conseguiu!' : ''}</p>
          {moves.length > 0 && (
            <button type="button" className="text-[11px] font-medium text-[var(--accent)] hover:underline" aria-expanded={showMoves} onClick={() => setShowMoves((v) => !v)}>
              {showMoves ? 'Ocultar movimentações' : `Ver movimentações (${moves.length})`}
            </button>
          )}
        </div>
        {showMoves && moves.length > 0 && (
          <ul className="mt-2 space-y-1 border-t border-[var(--border)] pt-2" aria-label={`Movimentações de ${goal.name}`}>
            {moves.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[var(--text-muted)]">{formatDateBR(item.createdAt.slice(0, 10))}</span>
                <span className={cn('font-medium tabular-nums', item.kind === 'withdraw' ? 'text-[var(--danger)]' : 'text-[var(--ok)]')}>
                  {item.kind === 'withdraw' ? '−' : '+'} {money(item.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
