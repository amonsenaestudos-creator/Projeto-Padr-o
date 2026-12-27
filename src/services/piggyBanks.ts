import { db } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';
import { EXPENSE_CATEGORIES, catLabel } from './life';

/**
 * Porquinhos percentuais (envelopes mensais).
 *
 * Um porquinho tem um valor base mensal (ex.: R$ 200) dividido em fatias por
 * categoria (ex.: 10% dizimo, 25% comida...). As fatias nunca passam de 100% e
 * o que sobra fica visivel como "nao alocado". Os gastos do porquinho sao
 * registrados aqui e NAO entram automaticamente no saldo geral de Financas.
 */

export interface PiggyAllocationInput {
  category: string;
  percent: number;
}

export interface PiggyAllocation {
  id: string;
  bankId: string;
  category: string;
  percent: number;
  sortOrder: number;
}

export interface PiggyTransaction {
  id: string;
  bankId: string;
  allocationId: string;
  description: string;
  amount: number;
  date: string;
  createdAt: string;
}

export interface PiggyBank {
  id: string;
  name: string;
  baseAmount: number;
  monthRef: string;
  recurring: boolean;
  createdAt: string;
  updatedAt: string;
  allocations: PiggyAllocation[];
  transactions: PiggyTransaction[];
}

export interface PiggyInput {
  name: string;
  baseAmount: number;
  monthRef?: string;
  recurring?: boolean;
  allocations: PiggyAllocationInput[];
}

export interface AllocationSlice {
  allocationId: string;
  category: string;
  percent: number;
  planned: number;
  spent: number;
  remaining: number;
  percentUsed: number;
  status: 'ok' | 'warning' | 'over';
}

export interface PiggySummary {
  baseAmount: number;
  allocated: number;
  unallocated: number;
  spent: number;
  remaining: number;
  percentSpent: number;
  slices: AllocationSlice[];
}

export function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const CATEGORY_VALUES: string[] = [...EXPENSE_CATEGORIES];

/** Valida nome, valor base e fatias. Devolve a mensagem de erro ou null. */
export function validatePiggyInput(input: PiggyInput): string | null {
  if (!input.name.trim()) return 'Dê um nome ao porquinho.';
  if (!Number.isFinite(input.baseAmount) || input.baseAmount <= 0) return 'Informe um valor base maior que zero.';
  if (input.baseAmount > 1_000_000_000) return 'O valor base é grande demais.';
  if (!Array.isArray(input.allocations) || input.allocations.length === 0) return 'Adicione pelo menos uma fatia com porcentagem.';
  const seen = new Set<string>();
  let sum = 0;
  for (const alloc of input.allocations) {
    if (!CATEGORY_VALUES.includes(alloc.category)) return 'Categoria de fatia inválida.';
    if (seen.has(alloc.category)) return `A categoria "${catLabel(alloc.category)}" aparece mais de uma vez.`;
    seen.add(alloc.category);
    if (!Number.isFinite(alloc.percent) || alloc.percent < 0 || alloc.percent > 100) {
      return `A porcentagem de ${catLabel(alloc.category)} deve ficar entre 0% e 100%.`;
    }
    sum += alloc.percent;
  }
  if (sum <= 0) return 'Pelo menos uma fatia precisa ter porcentagem maior que zero.';
  if (sum > 100 + 1e-6) return `As porcentagens somam ${Math.round(sum * 100) / 100}%; o máximo é 100%.`;
  return null;
}

export interface AllocationAmounts {
  slices: Array<{ category: string; percent: number; amount: number }>;
  total: number;
  allocated: number;
  unallocated: number;
}

/**
 * Converte porcentagens em reais arredondados ao centavo.
 *
 * O total alocado e `floor(base * soma% / 100)` em centavos; os centavos
 * restantes vao para as fatias com maior fracao (maior resto). Assim a soma
 * das fatias nunca ultrapassa o total, e com 100% a soma bate exatamente.
 */
export function allocateAmounts(baseAmount: number, allocations: PiggyAllocationInput[]): AllocationAmounts {
  const safeBase = Number.isFinite(baseAmount) && baseAmount > 0 ? roundCents(baseAmount) : 0;
  const baseCents = Math.round(safeBase * 100);
  const valid = allocations.filter((a) => Number.isFinite(a.percent) && a.percent > 0);
  const sumPct = valid.reduce((acc, a) => acc + a.percent, 0);
  if (sumPct > 100 + 1e-6) throw new Error('As porcentagens não podem passar de 100%.');
  if (sumPct <= 0 || baseCents <= 0) {
    return {
      slices: allocations.map((a) => ({ category: a.category, percent: Math.max(0, a.percent || 0), amount: 0 })),
      total: safeBase,
      allocated: 0,
      unallocated: safeBase,
    };
  }
  const targetCents = Math.floor((baseCents * Math.min(100, sumPct)) / 100 + 1e-9);
  const ideals = valid.map((a, index) => ({ index, ideal: (baseCents * a.percent) / 100 }));
  const cents = ideals.map((item) => Math.floor(item.ideal + 1e-9));
  let leftover = targetCents - cents.reduce((acc, c) => acc + c, 0);
  const order = ideals
    .map((item, i) => ({ i, remainder: item.ideal - cents[i]! }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  for (let k = 0; leftover > 0 && order.length > 0; k += 1) {
    const slot = order[k % order.length]!;
    cents[slot.i] = (cents[slot.i] ?? 0) + 1;
    leftover -= 1;
  }
  const byCategory = new Map<string, number>();
  valid.forEach((a, i) => byCategory.set(a.category, (byCategory.get(a.category) ?? 0) + (cents[i] ?? 0)));
  const slices = allocations.map((a) => {
    const value = byCategory.get(a.category) ?? 0;
    return { category: a.category, percent: Math.max(0, a.percent || 0), amount: value / 100 };
  });
  const allocatedCents = cents.reduce((acc, c) => acc + c, 0);
  return {
    slices,
    total: baseCents / 100,
    allocated: allocatedCents / 100,
    unallocated: (baseCents - allocatedCents) / 100,
  };
}

/** Calcula planejado x gasto x restante de cada fatia e o status visual. */
export function summarizePiggyBank(
  baseAmount: number,
  allocations: PiggyAllocation[],
  transactions: PiggyTransaction[],
): PiggySummary {
  const amounts = allocateAmounts(baseAmount, allocations.map((a) => ({ category: a.category, percent: a.percent })));
  const spentByAlloc = new Map<string, number>();
  for (const tx of transactions) {
    spentByAlloc.set(tx.allocationId, roundCents((spentByAlloc.get(tx.allocationId) ?? 0) + tx.amount));
  }
  const slices: AllocationSlice[] = allocations.map((alloc, index) => {
    const planned = amounts.slices[index]?.amount ?? 0;
    const spent = spentByAlloc.get(alloc.id) ?? 0;
    const remaining = roundCents(planned - spent);
    const percentUsed = planned > 0 ? Math.round((spent / planned) * 100) : spent > 0 ? 100 : 0;
    const status: AllocationSlice['status'] = spent > planned + 1e-9
      ? 'over'
      : planned > 0 && spent > 0 && spent < planned && spent / planned >= 0.8
        ? 'warning'
        : 'ok';
    return { allocationId: alloc.id, category: alloc.category, percent: alloc.percent, planned, spent, remaining, percentUsed, status };
  });
  const spent = roundCents(transactions.reduce((acc, tx) => acc + tx.amount, 0));
  return {
    baseAmount: amounts.total,
    allocated: amounts.allocated,
    unallocated: amounts.unallocated,
    spent,
    remaining: roundCents(amounts.total - spent),
    percentSpent: amounts.total > 0 ? Math.round((spent / amounts.total) * 100) : 0,
    slices,
  };
}

/** Normaliza as fatias digitadas como texto ("10", "12,5") em numeros; NaN sinaliza erro. */
export function parsePercent(raw: string): number {
  const value = raw.trim().replace('%', '').replace(',', '.');
  if (!value) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

const mapAllocation = (row: any): PiggyAllocation => ({
  id: String(row.id),
  bankId: String(row.bank_id),
  category: String(row.category),
  percent: Number(row.percent),
  sortOrder: Number(row.sort_order ?? 0),
});

const mapTransaction = (row: any): PiggyTransaction => ({
  id: String(row.id),
  bankId: String(row.bank_id),
  allocationId: String(row.allocation_id),
  description: String(row.description ?? ''),
  amount: Number(row.amount),
  date: String(row.date),
  createdAt: String(row.created_at),
});

export async function listPiggyBanks(): Promise<PiggyBank[]> {
  const [banks, allocs, txs] = await Promise.all([
    db.query<any>('SELECT * FROM piggy_banks ORDER BY created_at DESC'),
    db.query<any>('SELECT * FROM piggy_allocations ORDER BY sort_order ASC, created_at ASC'),
    db.query<any>('SELECT * FROM piggy_transactions ORDER BY date DESC, created_at DESC'),
  ]);
  const allocByBank = new Map<string, PiggyAllocation[]>();
  for (const row of allocs) {
    const a = mapAllocation(row);
    const list = allocByBank.get(a.bankId) ?? [];
    list.push(a);
    allocByBank.set(a.bankId, list);
  }
  const txByBank = new Map<string, PiggyTransaction[]>();
  for (const row of txs) {
    const t = mapTransaction(row);
    const list = txByBank.get(t.bankId) ?? [];
    list.push(t);
    txByBank.set(t.bankId, list);
  }
  return banks.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    baseAmount: Number(row.base_amount),
    monthRef: String(row.month_ref ?? ''),
    recurring: Number(row.recurring) !== 0,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    allocations: allocByBank.get(String(row.id)) ?? [],
    transactions: txByBank.get(String(row.id)) ?? [],
  }));
}

function cleanAllocations(allocations: PiggyAllocationInput[]): PiggyAllocationInput[] {
  return allocations.map((a) => ({ category: a.category, percent: Math.round(a.percent * 100) / 100 }));
}

export async function createPiggyBank(input: PiggyInput): Promise<string> {
  const error = validatePiggyInput(input);
  if (error) throw new Error(error);
  const id = createId();
  const ts = nowIso();
  const monthRef = (input.monthRef ?? todayISO().slice(0, 7)).slice(0, 7);
  await db.run(
    'INSERT INTO piggy_banks (id, name, base_amount, month_ref, recurring, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, input.name.trim().slice(0, 80), roundCents(input.baseAmount), monthRef, input.recurring === false ? 0 : 1, ts, ts],
  );
  const allocs = cleanAllocations(input.allocations);
  for (let i = 0; i < allocs.length; i += 1) {
    const alloc = allocs[i]!;
    await db.run(
      'INSERT INTO piggy_allocations (id, bank_id, category, percent, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [createId(), id, alloc.category, alloc.percent, i, ts],
    );
  }
  return id;
}

/**
 * Atualiza um porquinho mantendo os ids das fatias da mesma categoria (para os
 * gastos continuarem vinculados). Fatias removidas apagam seus gastos; devolve
 * quantos gastos foram removidos para a tela poder avisar com honestidade.
 */
export async function updatePiggyBank(id: string, input: PiggyInput): Promise<number> {
  const error = validatePiggyInput(input);
  if (error) throw new Error(error);
  const ts = nowIso();
  const monthRef = (input.monthRef ?? todayISO().slice(0, 7)).slice(0, 7);
  const existing = (await db.query<any>('SELECT * FROM piggy_allocations WHERE bank_id = ? ORDER BY sort_order ASC', [id])).map(mapAllocation);
  const allocs = cleanAllocations(input.allocations);
  const keep = new Set<string>();
  let removedTransactions = 0;
  await db.run(
    'UPDATE piggy_banks SET name = ?, base_amount = ?, month_ref = ?, recurring = ?, updated_at = ? WHERE id = ?',
    [input.name.trim().slice(0, 80), roundCents(input.baseAmount), monthRef, input.recurring === false ? 0 : 1, ts, id],
  );
  for (let i = 0; i < allocs.length; i += 1) {
    const alloc = allocs[i]!;
    const match = existing.find((row) => row.category === alloc.category && !keep.has(row.id));
    if (match) {
      keep.add(match.id);
      await db.run('UPDATE piggy_allocations SET percent = ?, sort_order = ? WHERE id = ?', [alloc.percent, i, match.id]);
    } else {
      await db.run(
        'INSERT INTO piggy_allocations (id, bank_id, category, percent, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [createId(), id, alloc.category, alloc.percent, i, ts],
      );
    }
  }
  for (const row of existing) {
    if (keep.has(row.id)) continue;
    const count = await db.query<any>('SELECT COUNT(*) AS c FROM piggy_transactions WHERE allocation_id = ?', [row.id]);
    removedTransactions += Number(count[0]?.c ?? 0);
    await db.run('DELETE FROM piggy_transactions WHERE allocation_id = ?', [row.id]);
    await db.run('DELETE FROM piggy_allocations WHERE id = ?', [row.id]);
  }
  return removedTransactions;
}

export async function deletePiggyBank(id: string): Promise<void> {
  await db.run('DELETE FROM piggy_transactions WHERE bank_id = ?', [id]);
  await db.run('DELETE FROM piggy_allocations WHERE bank_id = ?', [id]);
  await db.run('DELETE FROM piggy_banks WHERE id = ?', [id]);
}

export async function addPiggyTransaction(input: { bankId: string; allocationId: string; description: string; amount: number; date?: string }): Promise<string> {
  const description = input.description.trim().slice(0, 100);
  if (!description) throw new Error('Descreva o gasto.');
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error('Informe um valor maior que zero.');
  const owner = await db.query<any>('SELECT id FROM piggy_allocations WHERE id = ? AND bank_id = ? LIMIT 1', [input.allocationId, input.bankId]);
  if (!owner[0]) throw new Error('Esta fatia não pertence ao porquinho.');
  const id = createId();
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : todayISO();
  await db.run(
    'INSERT INTO piggy_transactions (id, bank_id, allocation_id, description, amount, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, input.bankId, input.allocationId, description, roundCents(input.amount), date, nowIso()],
  );
  await db.run('UPDATE piggy_banks SET updated_at = ? WHERE id = ?', [nowIso(), input.bankId]);
  return id;
}

export async function deletePiggyTransaction(id: string): Promise<void> {
  await db.run('DELETE FROM piggy_transactions WHERE id = ?', [id]);
}
