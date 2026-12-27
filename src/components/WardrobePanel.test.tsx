import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Outfit, WardrobeItem } from '@/services/wardrobe';

const mocks = vi.hoisted(() => ({
  listWardrobeItems: vi.fn(),
  listOutfits: vi.fn(),
  addWardrobeItem: vi.fn(),
  toggleWardrobeFavorite: vi.fn(),
  deleteWardrobeItem: vi.fn(),
  createOutfit: vi.fn(),
  updateOutfitItems: vi.fn(),
  deleteOutfit: vi.fn(),
  registerOutfitWear: vi.fn(),
}));

vi.mock('@/services/wardrobe', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/wardrobe')>();
  return {
    ...actual,
    listWardrobeItems: mocks.listWardrobeItems,
    listOutfits: mocks.listOutfits,
    addWardrobeItem: mocks.addWardrobeItem,
    toggleWardrobeFavorite: mocks.toggleWardrobeFavorite,
    deleteWardrobeItem: mocks.deleteWardrobeItem,
    createOutfit: mocks.createOutfit,
    updateOutfitItems: mocks.updateOutfitItems,
    deleteOutfit: mocks.deleteOutfit,
    registerOutfitWear: mocks.registerOutfitWear,
  };
});

import { WardrobePanel } from './WardrobePanel';

const camiseta: WardrobeItem = {
  id: 'i1', name: 'Camiseta branca', category: 'parte_cima', color: 'branco', season: 'todas',
  favorite: false, notes: '', photoId: '', createdAt: '', updatedAt: '',
};
const jeans: WardrobeItem = {
  id: 'i2', name: 'Jeans', category: 'parte_baixo', color: 'azul', season: 'todas',
  favorite: false, notes: '', photoId: '', createdAt: '', updatedAt: '',
};
const look: Outfit = {
  id: 'o1', name: 'Look de aula', occasion: 'faculdade', notes: '', favorite: false,
  wearCount: 0, lastWornOn: null, itemIds: ['i1'], createdAt: '', updatedAt: '',
};

let items: WardrobeItem[] = [];
let outfits: Outfit[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  items = [{ ...camiseta }, { ...jeans }];
  outfits = [{ ...look, itemIds: ['i1'] }];
  mocks.listWardrobeItems.mockImplementation(async () => items.map((item) => ({ ...item })));
  mocks.listOutfits.mockImplementation(async () => outfits.map((outfit) => ({ ...outfit, itemIds: [...outfit.itemIds] })));
  mocks.addWardrobeItem.mockImplementation(async (input: { name: string; category?: string; color?: string }) => {
    items.push({ ...camiseta, id: 'i3', name: input.name.trim(), category: 'parte_cima' as WardrobeItem['category'], color: input.color ?? '' });
    return 'i3';
  });
  mocks.createOutfit.mockResolvedValue('o2');
  mocks.registerOutfitWear.mockImplementation(async (id: string) => {
    const target = outfits.find((item) => item.id === id);
    if (target) { target.wearCount += 1; target.lastWornOn = '2026-12-27'; }
    return true;
  });
  mocks.deleteWardrobeItem.mockImplementation(async (id: string) => {
    items = items.filter((item) => item.id !== id);
    outfits = outfits.map((outfit) => ({ ...outfit, itemIds: outfit.itemIds.filter((value) => value !== id) }));
  });
  mocks.deleteOutfit.mockResolvedValue(undefined);
  mocks.updateOutfitItems.mockResolvedValue(undefined);
  mocks.toggleWardrobeFavorite.mockResolvedValue(undefined);
});

describe('WardrobePanel', () => {
  it('adiciona uma peça e recarrega a lista', async () => {
    render(<WardrobePanel />);
    await screen.findByLabelText('Nome da peça');

    fireEvent.change(screen.getByLabelText('Nome da peça'), { target: { value: 'Jaqueta' } });
    fireEvent.change(screen.getByLabelText('Categoria da peça'), { target: { value: 'casaco' } });
    fireEvent.change(screen.getByLabelText('Cor da peça'), { target: { value: 'preta' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar/i }));

    await waitFor(() => expect(mocks.addWardrobeItem).toHaveBeenCalledWith({ name: 'Jaqueta', category: 'casaco', color: 'preta', photoId: '' }));
    expect((await screen.findAllByText('Jaqueta')).length).toBeGreaterThan(0);
    expect(screen.getByRole('status')).toHaveTextContent('Peça adicionada ao guarda-roupa.');
  });

  it('mostra o erro do serviço quando a peça não tem nome', async () => {
    mocks.addWardrobeItem.mockRejectedValueOnce(new Error('Dê um nome à peça.'));
    render(<WardrobePanel />);
    await screen.findByLabelText('Nome da peça');

    fireEvent.change(screen.getByLabelText('Nome da peça'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Dê um nome à peça.');
  });

  it('monta um look escolhendo as peças e só habilita com nome e peça', async () => {
    render(<WardrobePanel />);
    await screen.findByLabelText('Nome da peça');

    const save = screen.getByRole('button', { name: /Salvar look/i });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nome do look'), { target: { value: 'Look de treino' } });
    expect(save).toBeDisabled();

    const picker = screen.getByRole('group', { name: 'Peças do novo look' });
    fireEvent.click(within(picker).getByRole('button', { name: 'Jeans' }));
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() => expect(mocks.createOutfit).toHaveBeenCalledWith({ name: 'Look de treino', occasion: 'dia a dia', itemIds: ['i2'] }));
    expect(screen.getByRole('status')).toHaveTextContent('Look salvo.');
  });

  it('registra "usar hoje", soma o uso e mostra o look mais usado', async () => {
    render(<WardrobePanel />);
    await screen.findByLabelText('Nome da peça');
    expect(within(screen.getByRole('group', { name: 'Peças do look Look de aula' })).getByRole('button', { name: 'Tirar Camiseta branca no look Look de aula' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/Mais usado/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Usar hoje o look Look de aula' }));
    await waitFor(() => expect(mocks.registerOutfitWear).toHaveBeenCalledWith('o1', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)));
    expect(await screen.findByText(/1 uso · último em 27\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText('Mais usado: Look de aula (1x)')).toBeInTheDocument();
  });

  it('solta uma peça de um look e exclui look sem apagar as peças', async () => {
    render(<WardrobePanel />);
    await screen.findByLabelText('Nome da peça');
    expect(within(screen.getByRole('group', { name: 'Peças do look Look de aula' })).getByRole('button', { name: 'Tirar Camiseta branca no look Look de aula' })).toHaveAttribute('aria-pressed', 'true');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Tirar Camiseta branca no look Look de aula' })).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar Camiseta branca no look Look de aula' }));
    await waitFor(() => expect(mocks.updateOutfitItems).toHaveBeenCalledWith('o1', []));

    fireEvent.click(screen.getByRole('button', { name: 'Excluir look Look de aula' }));
    await waitFor(() => expect(mocks.deleteOutfit).toHaveBeenCalledWith('o1'));
    expect(screen.getByRole('status')).toHaveTextContent('Look removido; as peças continuam no guarda-roupa.');
    expect(screen.getAllByText('Camiseta branca').length).toBeGreaterThan(0);
  });
});
