import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { LibraryItem } from '@/services/library';

const mocks = vi.hoisted(() => ({
  listLibrary: vi.fn(),
  listFolders: vi.fn(),
  listLinks: vi.fn(),
  listAllLinks: vi.fn(),
  toggleLibraryFavorite: vi.fn(),
  deleteLibraryItem: vi.fn(),
  updateLibraryItem: vi.fn(),
  createLibraryItem: vi.fn(),
  fileUsage: vi.fn(),
  getFile: vi.fn(),
  objectUrl: vi.fn(),
  putFile: vi.fn(),
  loadLinkCandidates: vi.fn(),
}));

vi.mock('@/services/library', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/library')>();
  return {
    ...actual,
    listLibrary: mocks.listLibrary,
    listFolders: mocks.listFolders,
    listLinks: mocks.listLinks,
    listAllLinks: mocks.listAllLinks,
    toggleLibraryFavorite: mocks.toggleLibraryFavorite,
    deleteLibraryItem: mocks.deleteLibraryItem,
    updateLibraryItem: mocks.updateLibraryItem,
    createLibraryItem: mocks.createLibraryItem,
  };
});
vi.mock('@/services/fileStore', () => ({
  MAX_FILE_BYTES: 25 * 1024 * 1024,
  MAX_TOTAL_BYTES: 200 * 1024 * 1024,
  fileUsage: mocks.fileUsage,
  getFile: mocks.getFile,
  objectUrl: mocks.objectUrl,
  putFile: mocks.putFile,
}));
vi.mock('@/services/links', () => ({ loadLinkCandidates: mocks.loadLinkCandidates }));
vi.mock('@/services/dataTransfer', () => ({ downloadTextFile: vi.fn() }));
vi.mock('@/features/library/ImageEditor', () => ({ ImageEditor: () => <div data-testid="image-editor" /> }));

import { LibraryPage } from './LibraryPage';

const items: LibraryItem[] = [
  {
    id: 'i1', title: 'Contrato', kind: 'pdf', description: '', url: '', folder: 'Trabalho', tags: ['jurídico'],
    favorite: true, fileKey: 'file-1', fileName: 'contrato.pdf', fileType: 'application/pdf', fileSize: 2048,
    note: '', createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z',
  },
  {
    id: 'i2', title: 'Ideia solta', kind: 'note', description: 'Rascunho', url: '', folder: '', tags: [],
    favorite: false, fileKey: null, fileName: null, fileType: null, fileSize: null,
    note: 'Anotação', createdAt: '2026-01-02T10:00:00.000Z', updatedAt: '2026-01-02T10:00:00.000Z',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listLibrary.mockImplementation(async () => items.map((item) => ({ ...item })));
  mocks.listFolders.mockResolvedValue(['Trabalho']);
  mocks.listLinks.mockResolvedValue([]);
  mocks.listAllLinks.mockResolvedValue([
    { id: 'l1', itemId: 'i2', targetType: 'task', targetId: 't1', createdAt: '', updatedAt: '' },
  ]);
  mocks.fileUsage.mockResolvedValue({ count: 1, bytes: 2048 });
  mocks.loadLinkCandidates.mockResolvedValue({});
  mocks.toggleLibraryFavorite.mockResolvedValue(undefined);
  mocks.deleteLibraryItem.mockResolvedValue(undefined);
  mocks.updateLibraryItem.mockResolvedValue(undefined);
  mocks.getFile.mockResolvedValue(null);
});

function renderPage() {
  return render(
    <MemoryRouter>
      <LibraryPage />
    </MemoryRouter>,
  );
}

describe('LibraryPage — layout de mídia', () => {
  it('mostra o trilho de pastas com contagem e o total de uso', async () => {
    renderPage();
    expect(await screen.findByRole('complementary', { name: /pastas/i })).toBeTruthy();
    expect((await screen.findAllByText('Trabalho')).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/2 KB/).length).toBeGreaterThanOrEqual(1);
  });

  it('lista os itens como cartões com tipo, pasta e contagem de uso', async () => {
    renderPage();
    expect(await screen.findByText('Contrato')).toBeTruthy();
    expect(screen.getAllByText('PDF').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Ideia solta')).toBeTruthy();
    expect(screen.getAllByText('Trabalho').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('· 2 KB')).toBeTruthy();
    expect(screen.getByText('· usado 1x')).toBeTruthy();
  });

  it('filtra pelo campo de busca do cabeçalho da grade', async () => {
    renderPage();
    const search = await screen.findByLabelText(/buscar na biblioteca/i);
    fireEvent.change(search, { target: { value: 'contrato' } });
    await waitFor(() => expect(screen.queryByText('Ideia solta')).toBeNull());
    expect(screen.getByText('Contrato')).toBeTruthy();
  });

  it('abre o editor de imagem apenas em itens de imagem com arquivo', async () => {
    renderPage();
    await screen.findByText('Contrato');
    expect(screen.queryByLabelText(/editar imagem/i)).toBeNull();
  });
});
