import { describe, expect, it } from 'vitest';
import {
  allocateAmounts, parsePercent, roundCents, summarizePiggyBank, validatePiggyInput,
  type PiggyAllocation, type PiggyTransaction,
} from './piggyBanks';

describe('Porquinhos percentuais — regras puras', () => {
  it('arredonda em centavos e lê porcentagens com vírgula', () => {
    expect(roundCents(10.239)).toBe(10.24);
    expect(roundCents(NaN)).toBe(0);
    expect(parsePercent('12,5')).toBe(12.5);
    expect(parsePercent('10%')).toBe(10);
    expect(parsePercent('')).toBe(0);
    expect(Number.isNaN(parsePercent('abc'))).toBe(true);
  });

  it('valida nome, valor base, categorias repetidas e soma acima de 100%', () => {
    const base = { name: 'Pé-de-meia', baseAmount: 200 };
    expect(validatePiggyInput({ ...base, name: ' ', allocations: [{ category: 'outros', percent: 10 }] })).toMatch(/nome/);
    expect(validatePiggyInput({ ...base, baseAmount: 0, allocations: [{ category: 'outros', percent: 10 }] })).toMatch(/maior que zero/);
    expect(validatePiggyInput({ ...base, allocations: [] })).toMatch(/pelo menos uma fatia/);
    expect(validatePiggyInput({ ...base, allocations: [{ category: 'alimentacao', percent: 60 }, { category: 'alimentacao', percent: 10 }] })).toMatch(/mais de uma vez/);
    expect(validatePiggyInput({ ...base, allocations: [{ category: 'alimentacao', percent: 70 }, { category: 'lazer', percent: 31 }] })).toMatch(/101%/);
    expect(validatePiggyInput({ ...base, allocations: [{ category: 'xyz', percent: 10 }] })).toMatch(/inválida/);
    expect(validatePiggyInput({ ...base, allocations: [{ category: 'alimentacao', percent: 0 }] })).toMatch(/maior que zero/);
    expect(validatePiggyInput({ ...base, allocations: [{ category: 'alimentacao', percent: 25 }, { category: 'lazer', percent: 20 }] })).toBeNull();
  });

  it('distribui R$ 200 em 10/25/20/45 e deixa o resto não alocado', () => {
    const result = allocateAmounts(200, [
      { category: 'outros', percent: 10 },
      { category: 'alimentacao', percent: 25 },
      { category: 'vestuario', percent: 20 },
      { category: 'lazer', percent: 45 },
    ]);
    expect(result.slices.map((s) => s.amount)).toEqual([20, 50, 40, 90]);
    expect(result.allocated).toBe(200);
    expect(result.unallocated).toBe(0);

    const partial = allocateAmounts(200, [{ category: 'outros', percent: 10 }, { category: 'alimentacao', percent: 25 }]);
    expect(partial.slices.map((s) => s.amount)).toEqual([20, 50]);
    expect(partial.allocated).toBe(70);
    expect(partial.unallocated).toBe(130);
  });

  it('fecha exatamente 100% mesmo com centavos quebrados e nunca passa do total', () => {
    const result = allocateAmounts(100.01, [
      { category: 'alimentacao', percent: 33.33 },
      { category: 'lazer', percent: 33.33 },
      { category: 'outros', percent: 33.34 },
    ]);
    const sum = result.slices.reduce((acc, s) => acc + Math.round(s.amount * 100), 0);
    expect(sum).toBe(10001);
    expect(result.allocated).toBe(100.01);
    expect(result.unallocated).toBe(0);

    const ninetyNine = allocateAmounts(3, [
      { category: 'alimentacao', percent: 33 },
      { category: 'lazer', percent: 33 },
      { category: 'outros', percent: 33 },
    ]);
    expect(ninetyNine.slices.map((s) => s.amount)).toEqual([0.99, 0.99, 0.99]);
    expect(ninetyNine.allocated).toBe(2.97);
    expect(ninetyNine.unallocated).toBe(0.03);
  });

  it('não aceita soma acima de 100% nem base zero', () => {
    expect(() => allocateAmounts(100, [{ category: 'outros', percent: 60 }, { category: 'lazer', percent: 50 }])).toThrow(/100%/);
    expect(allocateAmounts(0, [{ category: 'outros', percent: 10 }])).toMatchObject({ allocated: 0, unallocated: 0 });
  });

  it('calcula planejado x gasto x restante e sinaliza atenção e estouro', () => {
    const allocs: PiggyAllocation[] = [
      { id: 'a1', bankId: 'b1', category: 'alimentacao', percent: 25, sortOrder: 0 },
      { id: 'a2', bankId: 'b1', category: 'vestuario', percent: 20, sortOrder: 1 },
      { id: 'a3', bankId: 'b1', category: 'lazer', percent: 10, sortOrder: 2 },
    ];
    const txs: PiggyTransaction[] = [
      { id: 't1', bankId: 'b1', allocationId: 'a1', description: 'Mercado', amount: 45, date: '2026-12-01', createdAt: '' },
      { id: 't2', bankId: 'b1', allocationId: 'a2', description: 'Tênis', amount: 45, date: '2026-12-02', createdAt: '' },
      { id: 't3', bankId: 'b1', allocationId: 'a1', description: 'Feira', amount: 5, date: '2026-12-03', createdAt: '' },
      { id: 't4', bankId: 'b1', allocationId: 'a3', description: 'Cinema', amount: 0, date: '2026-12-03', createdAt: '' },
    ];
    const summary = summarizePiggyBank(200, allocs, txs);
    expect(summary.baseAmount).toBe(200);
    expect(summary.allocated).toBe(110);
    expect(summary.unallocated).toBe(90);
    expect(summary.spent).toBe(95);
    expect(summary.remaining).toBe(105);
    const [food, clothes, fun] = summary.slices;
    expect(food).toMatchObject({ planned: 50, spent: 50, remaining: 0, status: 'ok' });
    expect(clothes).toMatchObject({ planned: 40, spent: 45, remaining: -5, status: 'over' });
    expect(fun).toMatchObject({ planned: 20, spent: 0, remaining: 20, status: 'ok' });

    const warning = summarizePiggyBank(100, [{ id: 'x', bankId: 'b', category: 'lazer', percent: 100, sortOrder: 0 }], [
      { id: 'tx', bankId: 'b', allocationId: 'x', description: 'Show', amount: 85, date: '2026-12-01', createdAt: '' },
    ]);
    expect(warning.slices[0]).toMatchObject({ percentUsed: 85, remaining: 15, status: 'warning' });
    expect(warning.percentSpent).toBe(85);
  });
});
