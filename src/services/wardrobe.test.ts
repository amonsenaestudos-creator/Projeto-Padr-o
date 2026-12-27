import { describe, expect, it } from 'vitest';
import { categoryLabel, cleanItemIds, duplicateOutfitName, mostWornOutfit, occasionLabel, suggestOutfit, type WardrobeItem } from './wardrobe';
import { clampWithdraw } from './life';

describe('Guarda-roupa e looks', () => {
  it('traduz categorias e ocasiões conhecidas e cai num padrão seguro', () => {
    expect(categoryLabel('parte_cima')).toBe('Parte de cima');
    expect(categoryLabel('inexistente')).toBe('Outros');
    expect(occasionLabel('faculdade')).toBe('Faculdade');
    expect(occasionLabel('outra')).toBe('Dia a dia');
  });

  it('mantém só ids existentes, sem repetir e na ordem informada', () => {
    expect(cleanItemIds(['b', 'x', 'a', 'b', 'c'], ['a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
    expect(cleanItemIds([], ['a'])).toEqual([]);
    expect(cleanItemIds(['x'], [])).toEqual([]);
  });

  it('aponta o look mais usado só entre os que já foram usados', () => {
    expect(mostWornOutfit([{ name: 'A', wearCount: 0 }])).toBeNull();
    expect(mostWornOutfit([])).toBeNull();
    expect(mostWornOutfit([
      { name: 'A', wearCount: 2 },
      { name: 'B', wearCount: 5 },
      { name: 'C', wearCount: 5 },
    ])).toEqual({ name: 'B', wearCount: 5 });
  });
});

function piece(id: string, name: string, category: WardrobeItem['category'], favorite = false): WardrobeItem {
  return { id, name, category, color: '', season: 'todas', favorite, notes: '', photoId: '', createdAt: '', updatedAt: '' };
}

describe('Sugestão de look', () => {
  const wardrobe: WardrobeItem[] = [
    piece('c1', 'Camiseta branca', 'parte_cima'),
    piece('c2', 'Camisa azul', 'parte_cima', true),
    piece('b1', 'Jeans', 'parte_baixo'),
    piece('s1', 'Tênis', 'calcado'),
    piece('v1', 'Vestido preto', 'vestido'),
    piece('a1', 'Relógio', 'acessorio'),
  ];

  it('monta o look só com peças cadastradas e prefere favoritas', () => {
    const result = suggestOutfit(wardrobe, 'faculdade', { rotation: 0 });
    expect(result.itemIds).toEqual(['c2', 'b1', 's1']);
    expect(result.missingCategories).toEqual([]);
    expect(result.genericSuggestions).toEqual([]);
    expect(result.items.every((item) => wardrobe.includes(item))).toBe(true);
    expect(result.unusedItemIds).toEqual(expect.arrayContaining(['c1', 'v1', 'a1']));
  });

  it('varia entre peças equivalentes conforme a rotação e ignora as excluídas', () => {
    const first = suggestOutfit(wardrobe, 'dia a dia', { rotation: 0 });
    const second = suggestOutfit(wardrobe, 'dia a dia', { rotation: 1 });
    expect(first.itemIds[0]).toBe('c2');
    expect(second.itemIds[0]).toBe('c1');
    const excluded = suggestOutfit(wardrobe, 'dia a dia', { rotation: 0, excludeItemIds: ['c2'] });
    expect(excluded.itemIds[0]).toBe('c1');
  });

  it('diz o que falta e sugere peças genéricas sem fingir que existem no guarda-roupa', () => {
    const result = suggestOutfit([piece('c1', 'Camiseta', 'parte_cima')], 'treino', { rotation: 0 });
    expect(result.itemIds).toEqual(['c1']);
    expect(result.missingCategories).toEqual(['parte_baixo', 'calcado']);
    expect(result.genericSuggestions).toEqual([
      expect.stringMatching(/parte de baixo/),
      expect.stringMatching(/calçado/),
    ]);
    expect(result.items.map((i) => i.name)).toEqual(['Camiseta']);
  });

  it('para ocasião especial usa vestido quando existe e cai em cima+baixo quando não', () => {
    expect(suggestOutfit(wardrobe, 'ocasiao', { rotation: 0 }).itemIds).toEqual(['v1', 's1', 'a1']);
    const semVestido = wardrobe.filter((i) => i.category !== 'vestido');
    const result = suggestOutfit(semVestido, 'ocasiao', { rotation: 0 });
    expect(result.itemIds).toEqual(['c2', 'b1', 's1', 'a1']);
    expect(result.missingCategories).toEqual([]);
  });

  it('gera nomes livres para duplicar looks', () => {
    expect(duplicateOutfitName('Look de aula', ['Look de aula'])).toBe('Look de aula (cópia)');
    expect(duplicateOutfitName('Look de aula', ['Look de aula', 'Look de aula (cópia)'])).toBe('Look de aula (cópia 2)');
  });
});

describe('Porquinho das metas', () => {
  it('limita a retirada ao saldo guardado e arredonda em centavos', () => {
    expect(clampWithdraw(30, 50)).toBe(30);
    expect(clampWithdraw(80, 50)).toBe(50);
    expect(clampWithdraw(10.239, 50)).toBe(10.24);
    expect(clampWithdraw(20, 0)).toBe(0);
    expect(clampWithdraw(20, -5)).toBe(0);
    expect(clampWithdraw(NaN, 50)).toBe(0);
  });
});
