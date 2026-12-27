import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { FinanceGoal, FinanceTx } from '@/services/life';

const mocks = vi.hoisted(() => ({
  listTransactions: vi.fn(),
  listBudgets: vi.fn(),
  listGoals: vi.fn(),
  listGoalMoves: vi.fn(),
}));

vi.mock('@/services/life', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/life')>();
  return {
    ...actual,
    listTransactions: mocks.listTransactions,
    listBudgets: mocks.listBudgets,
    listGoals: mocks.listGoals,
    listGoalMoves: mocks.listGoalMoves,
  };
});
vi.mock('@/features/finance/CurrencyCard', () => ({ CurrencyCard: () => <div data-testid="currency-card" /> }));
vi.mock('@/features/finance/PiggyBanksPanel', () => ({ PiggyBanksPanel: () => <div data-testid="piggy-panel" /> }));

import { FinancePage } from './FinancePage';

const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);

const txs: FinanceTx[] = [
  {
    id: 't1', type: 'income', amount: 500, category: 'mesada', description: 'Mesada do mês',
    date: `${month}-02`, method: 'pix', notes: '', createdAt: '',
  },
  {
    id: 't2', type: 'expense', amount: 120, category: 'alimentacao', description: 'Mercado',
    date: `${month}-03`, method: 'debito', notes: '', createdAt: '',
  },
  {
    id: 't3', type: 'expense', amount: 80, category: 'transporte', description: 'Ônibus',
    date: `${month}-04`, method: 'dinheiro', notes: '', createdAt: '',
  },
];

const goal: FinanceGoal = {
  id: 'g1', name: 'Fone novo', target: 400, saved: 100, deadline: `${month}-20`,
  notes: '', createdAt: '',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listTransactions.mockResolvedValue(txs.map((tx) => ({ ...tx })));
  mocks.listBudgets.mockResolvedValue([]);
  mocks.listGoals.mockResolvedValue([{ ...goal }]);
  mocks.listGoalMoves.mockResolvedValue([]);
});

describe('FinancePage — visual de carteira', () => {
  it('mostra o saldo, as entradas e as saídas no cartão principal', async () => {
    render(<FinancePage />);
    expect(await screen.findByText('Saldo atual')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*300,00/)).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s*500,00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/R\$\s*200,00/).length).toBeGreaterThan(0);
  });

  it('resume os gastos do mês por categoria com fatia de cada uma', async () => {
    render(<FinancePage />);
    expect(await screen.findByRole('region', { name: 'Gastos por categoria no mês' })).toBeInTheDocument();
    expect(screen.getAllByText('Alimentação').length).toBeGreaterThan(0);
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
  });

  it('lista as movimentações com categoria e forma de pagamento', async () => {
    render(<FinancePage />);
    expect(await screen.findByText('Mercado')).toBeInTheDocument();
    expect(screen.getByText(/03\/\d{2}\/\d{4} • Alimentação • Débito/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir Mercado' })).toBeInTheDocument();
  });

  it('oferece ações rápidas para registrar, orçamento, metas e porquinhos', async () => {
    render(<FinancePage />);
    await screen.findByText('Saldo atual');
    for (const name of ['Registrar', 'Orçamento', 'Metas', 'Porquinhos']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByTestId('piggy-panel')).toBeInTheDocument();
  });

  it('mostra a meta com progresso e atalho para guardar', async () => {
    render(<FinancePage />);
    expect((await screen.findAllByText('Fone novo')).length).toBeGreaterThan(0);
    expect(screen.getByRole('progressbar', { name: 'Progresso da meta Fone novo' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('button', { name: 'Guardar em Fone novo' })).toBeInTheDocument();
  });
});
