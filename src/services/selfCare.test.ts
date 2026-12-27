import { describe, expect, it } from 'vitest';
import {
  bodyMetricValue, groupShoppingItems, metricChange, metricSeries, normalizeShoppingInput, parseMeasure, shoppingDescription,
  shoppingSummary, sortShoppingItems, validateBodyInput,
  type BodyAssessment, type ShoppingItem,
} from './selfCare';

function body(partial: Partial<BodyAssessment>): BodyAssessment {
  return {
    id: 'b', measuredOn: '2026-12-01', weight: null, bodyFat: null, waist: null, hip: null, chest: null, arm: null, thigh: null,
    notes: '', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '', ...partial,
  };
}

function shop(partial: Partial<ShoppingItem>): ShoppingItem {
  return {
    id: 's', name: 'Item', quantity: '', category: 'outros', priority: 'media', estimatedPrice: null, bought: false,
    boughtAt: null, convertedAt: null, notes: '', createdAt: '', updatedAt: '', ...partial,
  };
}

describe('Avaliação física — regras puras', () => {
  it('lê números com vírgula ou ponto e recusa texto', () => {
    expect(parseMeasure('72,5')).toBe(72.5);
    expect(parseMeasure(' 72.5 ')).toBe(72.5);
    expect(parseMeasure('')).toBeNull();
    expect(Number.isNaN(parseMeasure('abc'))).toBe(true);
  });

  it('valida data, faixa de cada medida e exige pelo menos uma medida', () => {
    expect(validateBodyInput({ measuredOn: '2026-12-01' })).toMatch(/pelo menos uma medida/);
    expect(validateBodyInput({ measuredOn: '01/12/2026', weight: 70 })).toMatch(/data/);
    expect(validateBodyInput({ measuredOn: '2026-12-01', weight: 5 })).toMatch(/entre 20 e 500/);
    expect(validateBodyInput({ measuredOn: '2026-12-01', body_fat: 80 })).toMatch(/entre 1 e 75/);
    expect(validateBodyInput({ measuredOn: '2026-12-01', waist: 80, notes: 'ok' })).toBeNull();
  });

  it('monta série ordenada por data, lê bodyFat e calcula variação', () => {
    const list = [
      body({ id: '2', measuredOn: '2026-12-10', weight: 69.5, bodyFat: 21 }),
      body({ id: '1', measuredOn: '2026-12-01', weight: 71, bodyFat: 22 }),
      body({ id: '3', measuredOn: '2026-12-05', weight: null, bodyFat: null }),
    ];
    expect(metricSeries(list, 'weight')).toEqual([
      { date: '2026-12-01', value: 71 },
      { date: '2026-12-10', value: 69.5 },
    ]);
    expect(bodyMetricValue(list[0]!, 'body_fat')).toBe(21);
    expect(metricSeries(list, 'body_fat').map((p) => p.value)).toEqual([22, 21]);
    expect(metricChange(list, 'weight')).toEqual({ first: 71, last: 69.5, delta: -1.5 });
    expect(metricChange(list, 'waist')).toBeNull();
  });
});

describe('Lista de compras — regras puras', () => {
  const items: ShoppingItem[] = [
    shop({ id: '1', name: 'Arroz', category: 'alimentacao', priority: 'baixa', estimatedPrice: 20 }),
    shop({ id: '2', name: 'Sabonete', category: 'higiene', priority: 'alta', estimatedPrice: 5.5 }),
    shop({ id: '3', name: 'Feijão', category: 'alimentacao', priority: 'alta', estimatedPrice: 8, bought: true }),
    shop({ id: '4', name: 'Creme', category: 'higiene', priority: 'media', estimatedPrice: 30 }),
  ];

  it('agrupa pendentes por categoria na ordem canônica e manda comprados para o fim', () => {
    const groups = groupShoppingItems(items);
    expect(groups.map((g) => g.category)).toEqual(['alimentacao', 'higiene']);
    expect(groups[0]!.items.map((i) => i.name)).toEqual(['Arroz']);
    expect(groups[1]!.items.map((i) => i.name)).toEqual(['Sabonete', 'Creme']);
    const sorted = sortShoppingItems(items);
    expect(sorted[sorted.length - 1]?.id).toBe('3');
  });

  it('resume quantidades e valores estimados separando pendentes de comprados', () => {
    expect(shoppingSummary(items)).toEqual({ total: 4, pending: 3, bought: 1, estimatedPending: 55.5, estimatedBought: 8 });
    expect(shoppingSummary([])).toEqual({ total: 0, pending: 0, bought: 0, estimatedPending: 0, estimatedBought: 0 });
  });

  it('normaliza o item e recusa nome vazio ou preço negativo', () => {
    expect(normalizeShoppingInput({ name: '  ' })).toEqual({ error: 'Dê um nome ao item da lista.' });
    expect(normalizeShoppingInput({ name: 'X', estimatedPrice: -1 })).toEqual({ error: 'O preço estimado não pode ser negativo.' });
    const parsed = normalizeShoppingInput({ name: '  Pão  ', quantity: ' 1 kg ', category: 'inexistente', priority: 'urgente', estimatedPrice: 7.999 });
    expect(parsed).toEqual({
      value: { name: 'Pão', quantity: '1 kg', category: 'outros', priority: 'media', estimatedPrice: 8, notes: '' },
    });
    expect(shoppingDescription({ name: 'Pão', quantity: '1 kg' })).toBe('Pão (1 kg)');
    expect(shoppingDescription({ name: 'Pão', quantity: '' })).toBe('Pão');
  });
});
