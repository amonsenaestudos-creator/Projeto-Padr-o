import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { FavoriteTrack, MusicPlaylist, MusicTrack } from '@/services/music';

const mocks = vi.hoisted(() => ({
  listPlaylists: vi.fn(),
  listTracks: vi.fn(),
  listFavoriteTracks: vi.fn(),
  listRecentPlays: vi.fn(),
  createPlaylist: vi.fn(),
  updatePlaylist: vi.fn(),
  deletePlaylist: vi.fn(),
  addTrack: vi.fn(),
  updateTrack: vi.fn(),
  deleteTrack: vi.fn(),
  toggleFavorite: vi.fn(),
  moveTrack: vi.fn(),
  recordPlay: vi.fn(),
  setPlaylistCover: vi.fn(),
  copyToClipboard: vi.fn(),
  getPhotoUrl: vi.fn(),
  savePhoto: vi.fn(),
  deletePhoto: vi.fn(),
}));

vi.mock('@/services/music', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/music')>();
  return {
    ...actual,
    listPlaylists: mocks.listPlaylists,
    listTracks: mocks.listTracks,
    listFavoriteTracks: mocks.listFavoriteTracks,
    listRecentPlays: mocks.listRecentPlays,
    createPlaylist: mocks.createPlaylist,
    updatePlaylist: mocks.updatePlaylist,
    deletePlaylist: mocks.deletePlaylist,
    addTrack: mocks.addTrack,
    updateTrack: mocks.updateTrack,
    deleteTrack: mocks.deleteTrack,
    toggleFavorite: mocks.toggleFavorite,
    moveTrack: mocks.moveTrack,
    recordPlay: mocks.recordPlay,
    setPlaylistCover: mocks.setPlaylistCover,
  };
});
vi.mock('@/utils/clipboard', () => ({ copyToClipboard: mocks.copyToClipboard }));
vi.mock('@/services/photoStore', () => ({
  getPhotoUrl: mocks.getPhotoUrl, savePhoto: mocks.savePhoto, deletePhoto: mocks.deletePhoto,
}));
vi.mock('@/components/FocusTimer', () => ({ FocusTimer: () => <div data-testid="focus-timer" /> }));

import { MusicPage } from './MusicPage';

const playlists: MusicPlaylist[] = [
  { id: 'p1', name: 'Foco', context: 'foco', description: '', createdAt: '', updatedAt: '', trackCount: 2, coverPhotoId: null },
  { id: 'p2', name: 'Treino', context: 'treino', description: '', createdAt: '', updatedAt: '', trackCount: 1, coverPhotoId: null },
];

const sol: MusicTrack = {
  id: 't1', playlistId: 'p1', title: 'Sol', artist: 'Banda', url: 'https://youtu.be/abc123', source: 'youtube',
  favorite: false, position: 1, createdAt: '', updatedAt: '',
};
const lua: MusicTrack = {
  id: 't2', playlistId: 'p1', title: 'Lua', artist: '', url: 'https://open.spotify.com/track/xyz', source: 'spotify',
  favorite: false, position: 2, createdAt: '', updatedAt: '',
};
const marcha: MusicTrack = {
  id: 't3', playlistId: 'p2', title: 'Marcha', artist: 'Trio', url: 'https://youtu.be/def456', source: 'youtube',
  favorite: false, position: 1, createdAt: '', updatedAt: '',
};

let tracksByPlaylist: Record<string, MusicTrack[]> = {};
let favorites: FavoriteTrack[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  tracksByPlaylist = { p1: [{ ...sol }, { ...lua }], p2: [{ ...marcha }] };
  favorites = [];
  mocks.listPlaylists.mockImplementation(async () => playlists.map((item) => ({ ...item })));
  mocks.listTracks.mockImplementation(async (playlistId: string) => (tracksByPlaylist[playlistId] ?? []).map((track) => ({ ...track })));
  mocks.listFavoriteTracks.mockImplementation(async () => favorites.map((track) => ({ ...track })));
  mocks.listRecentPlays.mockResolvedValue([]);
  mocks.recordPlay.mockResolvedValue(undefined);
  mocks.moveTrack.mockResolvedValue(true);
  mocks.toggleFavorite.mockResolvedValue(undefined);
  mocks.deleteTrack.mockResolvedValue(undefined);
  mocks.updateTrack.mockResolvedValue(undefined);
  mocks.addTrack.mockResolvedValue(undefined);
  mocks.copyToClipboard.mockResolvedValue(true);
  mocks.getPhotoUrl.mockResolvedValue(null);
});

async function renderPage() {
  render(<MusicPage />);
  // Espera a playlist "Foco" carregar com as faixas dela.
  await screen.findByText('Sol');
  await screen.findByText('Lua');
}

function playerRegion() {
  return screen.queryByRole('region', { name: 'Tocando agora' });
}

describe('MusicPage', () => {
  it('toca uma faixa e mantém o player aberto ao trocar de playlist', async () => {
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Tocar Sol' }));
    const player = playerRegion();
    expect(player).toBeInTheDocument();
    expect(within(player!).getByTitle('Player: Sol')).toHaveAttribute(
      'src', 'https://www.youtube-nocookie.com/embed/abc123',
    );
    expect(mocks.recordPlay).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), 'Foco');

    // Trocar de playlist não pode fechar nem sumir com o player.
    fireEvent.click(screen.getByRole('button', { name: /^Treino/ }));
    await screen.findByText('Marcha');
    // A lista agora é a da outra playlist (Sol saiu das faixas), mas o player continua.
    expect(screen.queryByRole('button', { name: 'Tocar Sol' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tocar Marcha' })).toBeInTheDocument();
    expect(playerRegion()).toBeInTheDocument();
    expect(within(playerRegion()!).getByTitle('Player: Sol')).toBeInTheDocument();

    // Fechar o player pelo botão funciona.
    fireEvent.click(screen.getByRole('button', { name: /Fechar player/i }));
    expect(playerRegion()).not.toBeInTheDocument();
  });

  it('excluir a faixa que está tocando fecha o player', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Tocar Sol' }));
    expect(playerRegion()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remover Sol' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(mocks.deleteTrack).toHaveBeenCalledWith('t1'));
    await waitFor(() => expect(playerRegion()).not.toBeInTheDocument());
  });

  it('edita nome, artista e link da faixa e recarrega a lista', async () => {
    await renderPage();
    const tracksCalls = mocks.listTracks.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'Editar Lua' }));
    fireEvent.change(screen.getByLabelText('Faixa'), { target: { value: '  Lua nova  ' } });
    fireEvent.change(screen.getByLabelText('Artista (opcional)'), { target: { value: 'Voz' } });
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'youtu.be/novo123' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar faixa/i }));

    await waitFor(() => expect(mocks.updateTrack).toHaveBeenCalledWith('t2', {
      title: '  Lua nova  ', artist: 'Voz', url: 'youtu.be/novo123',
    }));
    await waitFor(() => expect(mocks.listTracks.mock.calls.length).toBeGreaterThan(tracksCalls));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('mostra dentro do modal o erro de link repetido e não fecha o formulário', async () => {
    mocks.updateTrack.mockRejectedValueOnce(new Error('Este link já está na playlist como “Sol”.'));
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Editar Lua' }));
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://youtu.be/abc123' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar faixa/i }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Este link já está na playlist como “Sol”.');
    // O modal continua aberto com os dados preenchidos para corrigir.
    expect(within(dialog).getByLabelText('Link')).toHaveValue('https://youtu.be/abc123');
  });

  it('avisa quando o link adicionado já existe na playlist', async () => {
    mocks.addTrack.mockRejectedValueOnce(new Error('Este link já está na playlist como “Sol”.'));
    await renderPage();

    fireEvent.change(screen.getByLabelText('Nome da faixa'), { target: { value: 'Sol de novo' } });
    fireEvent.change(screen.getByLabelText('Link da faixa'), { target: { value: 'https://youtu.be/abc123' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Este link já está na playlist como “Sol”.');
  });

  it('move faixas na ordem manual e trava a reordenação durante busca ou filtro', async () => {
    await renderPage();

    expect(screen.getByRole('button', { name: 'Mover Sol para cima' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mover Lua para baixo' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Mover Lua para cima' }));
    await waitFor(() => expect(mocks.moveTrack).toHaveBeenCalledWith('p1', 't2', 'up'));

    fireEvent.change(screen.getByLabelText('Buscar na playlist'), { target: { value: 'sol' } });
    expect(screen.getByRole('button', { name: 'Mover Sol para cima' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mover Sol para baixo' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Mover Lua para cima' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Use as setas para mudar a ordem/i)).not.toBeInTheDocument();

    // Com o filtro de favoritas ligado (nenhuma favorita), nenhuma faixa aparece para reordenar.
    fireEvent.change(screen.getByLabelText('Buscar na playlist'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^Favoritas$/ }));
    expect(screen.queryByRole('button', { name: 'Mover Sol para baixo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mover Lua para cima' })).not.toBeInTheDocument();
  });

  it('copia a lista da playlist em texto e informa quando o navegador não deixa', async () => {
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Copiar lista de Foco' }));
    await waitFor(() => expect(mocks.copyToClipboard).toHaveBeenCalledTimes(1));
    const copied = mocks.copyToClipboard.mock.calls[0]![0] as string;
    expect(copied).toContain('Foco');
    expect(copied).toContain('1. Sol, Banda');
    expect(copied).toContain('https://youtu.be/abc123');
    expect(copied).toContain('2. Lua');
    expect(screen.getByRole('status')).toHaveTextContent('Lista de “Foco” copiada: 2 faixas');

    mocks.copyToClipboard.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar lista de Foco' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível copiar a lista neste navegador.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('favoritar atualiza o resumo e a coleção de favoritas', async () => {
    await renderPage();
    favorites = [{ ...sol, favorite: true, playlistName: 'Foco' }];
    mocks.toggleFavorite.mockImplementationOnce(async () => {
      tracksByPlaylist.p1 = [{ ...sol, favorite: true }, { ...lua }];
    });

    const summary = () => screen.getByRole('region', { name: 'Resumo da música' });
    expect(summary()).not.toHaveTextContent(/1 favorita/);
    fireEvent.click(screen.getByRole('button', { name: 'Favoritar Sol' }));

    await waitFor(() => expect(mocks.toggleFavorite).toHaveBeenCalledWith('t1'));
    await waitFor(() => expect(summary()).toHaveTextContent(/1 favorita/));
    expect(mocks.listFavoriteTracks.mock.calls.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: /Coleção de favoritas/i }));
    const section = await screen.findByRole('heading', { name: 'Favoritas de todas as playlists' });
    const card = section.closest('section')!;
    expect(within(card).getByRole('button', { name: 'Tocar Sol' })).toBeEnabled();
  });

  it('carrega favoritas e histórico já na abertura da página', async () => {
    favorites = [{ ...lua, favorite: true, playlistName: 'Foco' }];
    mocks.listRecentPlays.mockResolvedValueOnce([
      { id: 'play1', title: 'Última do dia', artist: 'Trio', playlistName: 'Treino', playedAt: '2026-12-27T10:00:00.000Z' },
    ]);
    render(<MusicPage />);
    await screen.findByText('Última do dia');
    expect(screen.getByRole('heading', { name: 'Ouvido recentemente' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Resumo da música' })).toHaveTextContent(/1 favorita/);
    expect(screen.getByRole('button', { name: /Coleção de favoritas/i })).toHaveTextContent('1');
  });

  it('não deixa tocar faixa sem link http(s) e não mostra botão de abrir para link inválido', async () => {
    tracksByPlaylist.p1 = [
      { ...sol, id: 't1', title: 'Sem link', url: '' },
      { ...lua, id: 't2', title: 'Link estranho', url: 'javascript:alert(1)' },
    ];
    render(<MusicPage />);
    await screen.findByText('Sem link');

    expect(screen.getByRole('button', { name: 'Tocar Sem link' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tocar Link estranho' })).toBeDisabled();
    expect(screen.queryByRole('link', { name: /Abrir Link estranho/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Abrir Sem link/ })).not.toBeInTheDocument();
  });
});
