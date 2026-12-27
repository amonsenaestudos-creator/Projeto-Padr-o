import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, ChevronDown, Copy, Disc3, ExternalLink, Headphones, Image as ImageIcon, Info, Loader2, Music2, Pause, Pencil, Play, Plus, Search, Star, Trash2,
} from 'lucide-react';
import { PageHeader, Modal, ConfirmDialog } from '@/components/ui';
import {
  MUSIC_CONTEXTS, MUSIC_SOURCE_PT, addTrack, contextLabel, createPlaylist, deletePlaylist, deleteTrack, detectSource,
  embedUrl, listFavoriteTracks, listPlaylists, listRecentPlays, listTracks, moveTrack, normalizeUrl, playlistAsText, recordPlay,
  safeExternalUrl, setPlaylistCover, setPlaylistWorkoutUse, titleFromUrl, toggleFavorite, updatePlaylist, updateTrack,
  type FavoriteTrack, type MusicContext, type MusicPlaylist, type MusicTrack, type PlayedTrack,
} from '@/services/music';
import { FocusTimer } from '@/components/FocusTimer';
import { Artwork, artGradient } from '@/features/media/Artwork';
import { deletePhoto, getPhotoUrl, savePhoto } from '@/services/photoStore';
import { copyToClipboard } from '@/utils/clipboard';
import { cn } from '@/utils/date';

export function MusicPage() {
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [context, setContext] = useState<MusicContext>('foco');
  const [workoutUse, setWorkoutUse] = useState(false);
  const [editing, setEditing] = useState<MusicPlaylist | null>(null);
  const [editName, setEditName] = useState('');
  const [editContext, setEditContext] = useState<MusicContext>('foco');
  const [editDescription, setEditDescription] = useState('');
  const [editWorkoutUse, setEditWorkoutUse] = useState(false);

  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackUrl, setTrackUrl] = useState('');

  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  // Faixa em reprodução guardada como cópia: trocar de playlist não fecha o player.
  const [playing, setPlaying] = useState<MusicTrack | null>(null);
  const playingId = playing?.id ?? null;
  const [confirm, setConfirm] = useState<{ kind: 'playlist' | 'track'; id: string; label: string } | null>(null);
  const [view, setView] = useState<'playlist' | 'favorites'>('playlist');
  const [contextFilter, setContextFilter] = useState<'todos' | MusicContext>('todos');
  const [composerOpen, setComposerOpen] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteTrack[]>([]);
  const [history, setHistory] = useState<PlayedTrack[]>([]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});

  const [editingTrack, setEditingTrack] = useState<MusicTrack | null>(null);
  const [editTrackTitle, setEditTrackTitle] = useState('');
  const [editTrackArtist, setEditTrackArtist] = useState('');
  const [editTrackUrl, setEditTrackUrl] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'error'>('idle');

  const reloadPlaylists = useCallback(async (preferId?: string) => {
    const list = await listPlaylists();
    setPlaylists(list);
    void listFavoriteTracks().then(setFavorites).catch(() => setFavorites([]));
    void listRecentPlays(6).then(setHistory).catch(() => setHistory([]));
    setSelectedId((current) => {
      const wanted = preferId ?? current;
      if (wanted && list.some((item) => item.id === wanted)) return wanted;
      return list[0]?.id ?? null;
    });
  }, []);

  const reloadTracks = useCallback(async (playlistId: string | null) => {
    if (!playlistId) { setTracks([]); return; }
    setTracks(await listTracks(playlistId));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await listPlaylists();
        if (!alive) return;
        setPlaylists(list);
        // Link vindo do treino ou de fora: /musica?playlist=ID ja abre a playlist pedida.
        const wantedPlaylist = new URLSearchParams(window.location.search).get('playlist');
        setSelectedId((wantedPlaylist && list.some((item) => item.id === wantedPlaylist) ? wantedPlaylist : list[0]?.id) ?? null);
        // Favoritas e histórico também vêm do banco na abertura, não só depois de editar.
        void listFavoriteTracks().then((items) => { if (alive) setFavorites(items); }).catch(() => { if (alive) setFavorites([]); });
        void listRecentPlays(6).then((items) => { if (alive) setHistory(items); }).catch(() => { if (alive) setHistory([]); });
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'Não foi possível carregar as playlists.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { void reloadTracks(selectedId).catch(() => setTracks([])); }, [selectedId, reloadTracks]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const entries: Record<string, string> = {};
      for (const playlist of playlists) {
        if (!playlist.coverPhotoId) continue;
        const url = await getPhotoUrl(playlist.coverPhotoId).catch(() => null);
        if (url) entries[playlist.id] = url;
      }
      if (!alive) return;
      setCoverUrls((current) => {
        for (const url of Object.values(current)) URL.revokeObjectURL(url);
        return entries;
      });
    };
    void load();
    return () => { alive = false; };
  }, [playlists]);

  useEffect(() => () => {
    for (const url of Object.values(coverUrls)) URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(() => playlists.find((item) => item.id === selectedId) ?? null, [playlists, selectedId]);

  const visibleTracks = useMemo(() => {
    const term = query.trim().toLowerCase();
    return tracks.filter((track) => {
      if (onlyFavorites && !track.favorite) return false;
      if (!term) return true;
      return `${track.title} ${track.artist}`.toLowerCase().includes(term);
    });
  }, [tracks, query, onlyFavorites]);

  const creating = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setError('Dê um nome à playlist.'); return; }
    setError(null);
    try {
      const id = await createPlaylist({ name, context });
      if (workoutUse) await setPlaylistWorkoutUse(id, true);
      setName('');
      setWorkoutUse(false);
      await reloadPlaylists(id);
      setSelectedId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a playlist.');
    }
  };

  const openEdit = (playlist: MusicPlaylist) => {
    setEditing(playlist);
    setEditName(playlist.name);
    setEditContext(playlist.context);
    setEditDescription(playlist.description);
    setEditWorkoutUse(Boolean(playlist.workoutUse));
    setModalError(null);
  };

  const toggleWorkoutUse = async (playlist: MusicPlaylist) => {
    setError(null);
    setBusy(true);
    try {
      await setPlaylistWorkoutUse(playlist.id, !playlist.workoutUse);
      await reloadPlaylists(playlist.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível mudar a playlist de treino.');
    } finally { setBusy(false); }
  };

  const saveEdit = async () => {
    if (!editing || !editName.trim()) return;
    setBusy(true);
    setModalError(null);
    try {
      await updatePlaylist(editing.id, { name: editName, context: editContext, description: editDescription });
      if (editWorkoutUse !== Boolean(editing.workoutUse)) await setPlaylistWorkoutUse(editing.id, editWorkoutUse);
      setEditing(null);
      await reloadPlaylists(editing.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível salvar.';
      setError(message);
      setModalError(message);
    } finally { setBusy(false); }
  };

  const openEditTrack = (track: MusicTrack) => {
    setEditingTrack(track);
    setEditTrackTitle(track.title);
    setEditTrackArtist(track.artist);
    setEditTrackUrl(track.url);
    setModalError(null);
  };

  const saveEditTrack = async () => {
    if (!editingTrack) return;
    if (!editTrackTitle.trim()) { setModalError('Dê um nome à faixa.'); return; }
    setBusy(true);
    setModalError(null);
    try {
      await updateTrack(editingTrack.id, { title: editTrackTitle, artist: editTrackArtist, url: editTrackUrl });
      if (playing?.id === editingTrack.id) {
        const url = normalizeUrl(editTrackUrl);
        setPlaying({ ...playing, title: editTrackTitle.trim(), artist: editTrackArtist.trim(), url, source: detectSource(url) });
      }
      setEditingTrack(null);
      setError(null);
      await reloadTracks(selectedId);
      await reloadPlaylists(selectedId ?? undefined);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Não foi possível salvar a faixa.');
    } finally { setBusy(false); }
  };

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId) return;
    const finalTitle = trackTitle.trim() || titleFromUrl(trackUrl);
    if (!finalTitle) { setError('Informe o nome da faixa ou cole um link.'); return; }
    setError(null);
    setCopyState('idle');
    try {
      await addTrack({ playlistId: selectedId, title: finalTitle, artist: trackArtist, url: trackUrl });
      setTrackTitle(''); setTrackArtist(''); setTrackUrl('');
      await reloadTracks(selectedId);
      await reloadPlaylists(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível adicionar a faixa.');
    }
  };

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === 'playlist') {
        await deletePlaylist(confirm.id);
        if (playing?.playlistId === confirm.id) setPlaying(null);
        await reloadPlaylists();
      } else {
        await deleteTrack(confirm.id);
        if (playing?.id === confirm.id) setPlaying(null);
        await reloadTracks(selectedId);
        await reloadPlaylists(selectedId ?? undefined);
      }
      setConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir.');
    } finally { setBusy(false); }
  };

  const playTrack = (track: MusicTrack, playlistName = selected?.name ?? '') => {
    const same = playing?.id === track.id;
    setPlaying(same ? null : track);
    if (!same) {
      if (track.playlistId !== selectedId) setSelectedId(track.playlistId);
      setView('playlist');
      void recordPlay(track, playlistName).then(() => listRecentPlays(6).then(setHistory)).catch(() => undefined);
    }
  };

  const toggleTrackFavorite = async (track: MusicTrack) => {
    try {
      await toggleFavorite(track.id);
      await reloadTracks(selectedId);
      // Mantém o resumo e a coleção de favoritas em dia, não só a lista da playlist.
      await reloadPlaylists(selectedId ?? undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a favorita.');
    }
  };

  const move = async (track: MusicTrack, direction: 'up' | 'down') => {
    if (!selectedId) return;
    try {
      const moved = await moveTrack(selectedId, track.id, direction);
      if (moved) {
        setCopyState('idle');
        await reloadTracks(selectedId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reordenar a faixa.');
    }
  };

  const copyList = async () => {
    if (!selected) return;
    const ok = await copyToClipboard(playlistAsText(selected.name, tracks));
    setCopyState(ok ? 'ok' : 'error');
  };

  const changeCover = async (file: File | null) => {
    if (!editing || !file) return;
    setBusy(true);
    try {
      const meta = await savePhoto(file);
      if (editing.coverPhotoId) await deletePhoto(editing.coverPhotoId);
      await setPlaylistCover(editing.id, meta.id);
      await reloadPlaylists(editing.id);
      setEditing({ ...editing, coverPhotoId: meta.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a capa.');
    } finally { setBusy(false); }
  };

  const playingEmbed = playing ? embedUrl(playing.url) : null;
  const playingLink = playing ? safeExternalUrl(playing.url) : null;

  const filteredPlaylists = contextFilter === 'todos' ? playlists : playlists.filter((item) => item.context === contextFilter);

  return (
    <div className="space-y-6">
      <div className="music-app">
        <header className="music-top">
          <div className="min-w-0">
            <p className="music-eyebrow"><span className="music-eyebrow-dot" aria-hidden="true" /> Som e ritmo</p>
            <h1 className="music-heading">Música</h1>
            <p className="music-lead">Playlists por contexto, foco, estudo, treino, caminho, dormir. Só a organização fica salva aqui; o som abre no player oficial.</p>
          </div>
          <button
            type="button"
            className="music-new-btn"
            onClick={() => setComposerOpen((value) => !value)}
            aria-expanded={composerOpen}
            aria-controls="music-composer"
          >
            {composerOpen ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {composerOpen ? 'Fechar' : 'Nova playlist'}
          </button>
        </header>

        {error && (
          <p className="rounded-[12px] border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200" role="alert">
            {error}
          </p>
        )}

        <section className="music-summary" aria-label="Resumo da música">
          <div className="music-stat">
            <span className="music-stat-icon"><Disc3 className="h-4 w-4" aria-hidden="true" /></span>
            <span><strong>{playlists.length}</strong> playlist{playlists.length === 1 ? '' : 's'}</span>
          </div>
          <div className="music-stat">
            <span className="music-stat-icon"><Headphones className="h-4 w-4" aria-hidden="true" /></span>
            <span><strong>{playlists.reduce((sum, item) => sum + item.trackCount, 0)}</strong> faixa{playlists.reduce((sum, item) => sum + item.trackCount, 0) === 1 ? '' : 's'} organizada{playlists.reduce((sum, item) => sum + item.trackCount, 0) === 1 ? '' : 's'}</span>
          </div>
          <div className="music-stat">
            <span className="music-stat-icon"><Star className="h-4 w-4" aria-hidden="true" /></span>
            <span><strong>{favorites.length}</strong> favorita{favorites.length === 1 ? '' : 's'}</span>
          </div>
        </section>

        <div className="music-toolbar">
          <div className="music-chips" role="group" aria-label="Filtrar playlists por contexto">
            <button
              type="button"
              className={cn('music-chip', contextFilter === 'todos' && 'is-active')}
              aria-pressed={contextFilter === 'todos'}
              onClick={() => setContextFilter('todos')}
            >
              Todas
            </button>
            {MUSIC_CONTEXTS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={cn('music-chip', contextFilter === item.value && 'is-active')}
                aria-pressed={contextFilter === item.value}
                onClick={() => setContextFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={cn('music-chip music-chip-fav', view === 'favorites' && 'is-active')}
            aria-pressed={view === 'favorites'}
            onClick={() => setView((current) => current === 'favorites' ? 'playlist' : 'favorites')}
          >
            <Star className="h-3.5 w-3.5" aria-hidden="true" /> Coleção de favoritas <span className="music-chip-count">{favorites.length}</span>
          </button>
        </div>

        {composerOpen && (
          <form id="music-composer" onSubmit={(e) => void creating(e)} className="music-composer">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--text)]">Nova playlist</p>
              <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">Dê um nome e escolha o momento em que ela entra.</p>
            </div>
            <input
              className="input min-w-0 flex-[1.4_1_200px]"
              placeholder="Ex.: Concentração de manhã"
              value={name}
              maxLength={80}
              aria-label="Nome da playlist"
              onChange={(e) => setName(e.target.value)}
            />
            <select className="input min-w-0 flex-1" value={context} aria-label="Contexto da playlist" onChange={(e) => setContext(e.target.value as MusicContext)}>
              {MUSIC_CONTEXTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <button type="submit" className="btn-primary shrink-0"><Plus className="h-4 w-4" aria-hidden="true" /> Criar</button>
            <label className="flex w-full cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={workoutUse} onChange={(e) => setWorkoutUse(e.target.checked)} />
              Usar no treino (oferecer ao iniciar um treino)
            </label>
          </form>
        )}

        {loading ? (
          <p className="flex items-center gap-2 px-1 text-sm text-[var(--text-muted)]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando playlists…</p>
        ) : playlists.length === 0 ? (
          <div className="music-empty">
            <span className="music-empty-icon"><Disc3 className="h-6 w-6" aria-hidden="true" /></span>
            <p className="text-base font-semibold text-[var(--text)]">Nenhuma playlist ainda</p>
            <p className="max-w-sm text-sm text-[var(--text-muted)]">Toque em “Nova playlist”, dê um nome ao momento e cole os links das músicas que combinam com ele.</p>
            <button type="button" className="btn-primary" onClick={() => setComposerOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> Nova playlist</button>
          </div>
        ) : filteredPlaylists.length === 0 ? (
          <p className="music-note">Nenhuma playlist desse contexto ainda. Crie uma em “Nova playlist” ou volte para “Todas”.</p>
        ) : (
          <ul className="music-grid" aria-label="Playlists">
            {filteredPlaylists.map((playlist) => {
              const active = playlist.id === selectedId && view !== 'favorites';
              return (
                <li key={playlist.id}>
                  <button
                    type="button"
                    aria-label={playlist.name}
                    aria-pressed={active}
                    className={cn('music-card', active && 'is-active')}
                    onClick={() => { setSelectedId(playlist.id); setView('playlist'); setQuery(''); setOnlyFavorites(false); setCopyState('idle'); }}
                  >
                    <span className="music-card-art">
                      <Artwork className="music-cover" seed={playlist.name} src={coverUrls[playlist.id] ?? null} size={180} radius={18} />
                      <span className="music-card-play" aria-hidden="true">
                        {active ? <span className="music-eq"><i /><i /><i /></span> : <Play className="h-4 w-4 fill-current" />}
                      </span>
                    </span>
                    <span className="music-card-body">
                      <span className="music-card-name">{playlist.name}</span>
                      <span className="music-card-meta">
                        {contextLabel(playlist.context)} · {playlist.trackCount} faixa{playlist.trackCount === 1 ? '' : 's'}{playlist.workoutUse ? ' · de treino' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {playing && (
          <section
            className="music-now"
            aria-label="Tocando agora"
            style={{ backgroundImage: artGradient(playing.title) }}
          >
            <Artwork
              className="music-now-art"
              seed={playing.title}
              size={168}
              radius="50%"
              showInitials
            />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70">Tocando agora</p>
              <p className="music-now-title mt-1 break-words">{playing.title}</p>
              <p className="music-now-sub mt-1 break-words">
                {playing.artist || MUSIC_SOURCE_PT[playing.source]}
                {' · '}{MUSIC_SOURCE_PT[playing.source]}
              </p>
            </div>
            <div className="music-now-controls">
              {playingLink && (
                <a
                  className="music-now-btn"
                  href={playingLink}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Abrir ${playing.title} no app original`}
                  title="Abrir no app original"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              <span className="music-now-btn music-now-btn-main" aria-hidden="true">
                <span className="music-eq"><i /><i /><i /></span>
              </span>
              <button
                className="music-now-btn"
                onClick={() => setPlaying(null)}
                aria-label="Fechar player"
                title="Fechar player"
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {playingEmbed ? (
              <div className="music-now-embed aspect-video">
                <iframe
                  key={playingEmbed}
                  src={playingEmbed}
                  title={`Player: ${playing.title}`}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            ) : (
              <p className="text-[12px] leading-5 text-white/75">
                Este link não tem player embutido.
                {playingLink
                  ? ' O botão de link abre o app original.'
                  : ' Edite a faixa e informe um endereço http(s) para abrir fora.'}
              </p>
            )}
          </section>
        )}

        {view === 'favorites' ? (
          <section className="music-panel">
            <div className="music-panel-head">
              <div>
                <p className="music-panel-kicker">Coleção</p>
                <h2 className="music-panel-title">Favoritas de todas as playlists</h2>
              </div>
              <span className="music-panel-count">{favorites.length} faixa{favorites.length === 1 ? '' : 's'}</span>
            </div>
            {favorites.length === 0 ? (
              <p className="music-note mt-3">Marque a estrela em uma faixa para montar esta coleção.</p>
            ) : (
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {favorites.map((track) => (
                  <li key={track.id} className="music-row">
                    <Artwork seed={track.title} size={40} radius={10} showInitials={false} />
                    <button
                      className="music-play-round"
                      onClick={() => playTrack(track, track.playlistName)}
                      disabled={!safeExternalUrl(track.url)}
                      aria-label={`Tocar ${track.title}`}
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{track.title}</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">{track.artist ? `${track.artist} · ` : ''}{track.playlistName}</p>
                    </div>
                    <button
                      className="icon-btn !h-8 !w-8"
                      onClick={() => void toggleFavorite(track.id).then(() => reloadPlaylists()).catch(() => undefined)}
                      aria-label={`Remover ${track.title} das favoritas`}
                    >
                      <Star className="h-3.5 w-3.5 fill-[var(--accent)] text-[var(--accent)]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : !selected ? (
          <div className="music-empty">
            <span className="music-empty-icon"><Music2 className="h-5 w-5" aria-hidden="true" /></span>
            <p className="text-base font-semibold text-[var(--text)]">Escolha ou crie uma playlist</p>
            <p className="max-w-sm text-sm text-[var(--text-muted)]">Depois de criar, cole links do YouTube, Spotify, Deezer, SoundCloud ou Apple Music.</p>
          </div>
        ) : (
          <>
            <section className="music-panel overflow-hidden !p-0">
              <div className="music-hero" style={{ backgroundImage: artGradient(selected.name) }}>
                <Artwork seed={selected.name} src={coverUrls[selected.id] ?? null} size={96} radius={18} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="badge badge-neutral">{contextLabel(selected.context)}</span>
                    {selected.workoutUse && <span className="badge badge-info">De treino</span>}
                  </div>
                  <h2 className="music-hero-title mt-1">{selected.name}</h2>
                  <p className="music-hero-sub mt-0.5">
                    {contextLabel(selected.context)} · {selected.trackCount} faixa{selected.trackCount === 1 ? '' : 's'}
                  </p>
                  {selected.description
                    ? <p className="music-hero-desc mt-1.5">{selected.description}</p>
                    : <p className="music-hero-desc mt-1.5">Playlist deste aparelho. O player oficial abre ao tocar.</p>}
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-1.5 self-start">
                  <button
                    type="button"
                    className={cn('music-hero-btn', selected.workoutUse && '!border-white/60')}
                    aria-pressed={Boolean(selected.workoutUse)}
                    disabled={busy}
                    onClick={() => void toggleWorkoutUse(selected)}
                    title="Ao iniciar um treino, esta playlist é oferecida para abrir"
                  >
                    {selected.workoutUse ? 'De treino ✓' : 'Usar no treino'}
                  </button>
                  <button
                    className="icon-btn !h-8 !w-8"
                    onClick={() => void copyList()}
                    disabled={tracks.length === 0}
                    aria-label={`Copiar lista de ${selected.name}`}
                    title={tracks.length === 0 ? 'Adicione faixas para copiar a lista' : 'Copiar lista (nome, artista e links)'}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button className="icon-btn !h-8 !w-8" onClick={() => openEdit(selected)} aria-label={`Editar ${selected.name}`} title="Editar playlist">
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    className="icon-btn !h-8 !w-8 text-[var(--danger)]"
                    onClick={() => setConfirm({ kind: 'playlist', id: selected.id, label: selected.name })}
                    aria-label={`Excluir ${selected.name}`}
                    title="Excluir playlist"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="music-add">
                <p className="label !mb-0">Adicionar faixa</p>
                <form onSubmit={(e) => void add(e)} className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1.2fr_auto]">
                  <input className="input" placeholder="Faixa" value={trackTitle} maxLength={120} aria-label="Nome da faixa" onChange={(e) => setTrackTitle(e.target.value)} />
                  <input className="input" placeholder="Artista (opcional)" value={trackArtist} maxLength={80} aria-label="Artista" onChange={(e) => setTrackArtist(e.target.value)} />
                  <input className="input" placeholder="Cole o link" value={trackUrl} maxLength={500} aria-label="Link da faixa" onChange={(e) => setTrackUrl(e.target.value)} />
                  <button type="submit" className="btn-primary shrink-0"><Plus className="h-4 w-4" aria-hidden="true" /> Adicionar</button>
                </form>
                {trackUrl.trim() && (
                  <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                    {embedUrl(trackUrl) ? 'Link reconhecido: dá para tocar aqui mesmo.' : 'Sem player embutido: o botão abre o link original.'}
                  </p>
                )}
              </div>
            </section>

            <FocusTimer playlistId={selectedId} />

            <div className="music-toolbar">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" aria-hidden="true" />
                <input
                  className="input !pl-9"
                  placeholder="Buscar faixa ou artista"
                  value={query}
                  aria-label="Buscar na playlist"
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button
                className={cn('chip !min-h-9 !px-3 !text-xs', onlyFavorites && 'chip-active')}
                aria-pressed={onlyFavorites}
                onClick={() => setOnlyFavorites((v) => !v)}
              >
                <Star className={cn('h-3.5 w-3.5', onlyFavorites && 'fill-current')} aria-hidden="true" /> Favoritas
              </button>
              {tracks.length > 0 && (
                <span className="shrink-0 text-[11.5px] text-[var(--text-soft)]" aria-live="polite">
                  {visibleTracks.length}/{tracks.length}
                </span>
              )}
            </div>
            {copyState !== 'idle' && (
              <p
                role={copyState === 'error' ? 'alert' : 'status'}
                className={cn('px-1 text-[11.5px]', copyState === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--danger)]')}
              >
                {copyState === 'ok'
                  ? `Lista de “${selected.name}” copiada: ${tracks.length} faixa${tracks.length === 1 ? '' : 's'} com nome, artista e link.`
                  : 'Não foi possível copiar a lista neste navegador.'}
              </p>
            )}
            {tracks.length > 1 && !onlyFavorites && !query.trim() && (
              <p className="px-1 text-[11px] text-[var(--text-soft)]">Use as setas para mudar a ordem da playlist; ela fica salva neste aparelho.</p>
            )}

            {tracks.length === 0 ? (
              <div className="music-empty">
                <span className="music-empty-icon"><Music2 className="h-5 w-5" aria-hidden="true" /></span>
                <p className="text-base font-semibold text-[var(--text)]">Playlist vazia</p>
                <p className="max-w-sm text-sm text-[var(--text-muted)]">Adicione a primeira faixa pelo campo acima, nome e link bastam.</p>
              </div>
            ) : visibleTracks.length === 0 ? (
              <p className="px-1 text-sm text-[var(--text-muted)]">Nada encontrado com esse filtro.</p>
            ) : (
              <ul className="space-y-1.5">
                {visibleTracks.map((track) => {
                  const canEmbed = Boolean(embedUrl(track.url));
                  const externalLink = safeExternalUrl(track.url);
                  const index = tracks.findIndex((item) => item.id === track.id);
                  const reorderLocked = Boolean(query.trim()) || onlyFavorites;
                  const isPlaying = playingId === track.id;
                  const reorderHint = reorderLocked
                    ? 'Limpe a busca e o filtro de favoritas para reordenar'
                    : 'A ordem fica salva neste aparelho';
                  return (
                    <li key={track.id} className={cn('music-track flex-wrap sm:flex-nowrap', isPlaying && 'music-track-playing')}>
                      <Artwork seed={track.title} size={40} radius={10} showInitials={false} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{track.title}</p>
                        <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                          {track.artist ? `${track.artist} · ` : ''}{MUSIC_SOURCE_PT[track.source]}{externalLink ? (canEmbed ? '' : ' · abre fora') : ' · sem link'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className={cn('music-play-round', isPlaying && 'music-play-round-on')}
                        onClick={() => playTrack(track)}
                        disabled={!externalLink}
                        aria-label={isPlaying ? `Fechar player de ${track.title}` : `Tocar ${track.title}`}
                      >
                        {isPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                      </button>
                      <div className="flex w-full shrink-0 items-center justify-end gap-0.5 sm:w-auto">
                        <button
                          className="icon-btn !h-8 !w-8"
                          onClick={() => void toggleTrackFavorite(track)}
                          aria-label={track.favorite ? `Remover ${track.title} das favoritas` : `Favoritar ${track.title}`}
                          title="Favorita"
                        >
                          <Star className={cn('h-4 w-4', track.favorite ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
                        </button>
                        <button
                          className="icon-btn !h-8 !w-8 disabled:opacity-35"
                          onClick={() => void move(track, 'up')}
                          disabled={reorderLocked || index <= 0}
                          aria-label={`Mover ${track.title} para cima`}
                          title={reorderHint}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          className="icon-btn !h-8 !w-8 disabled:opacity-35"
                          onClick={() => void move(track, 'down')}
                          disabled={reorderLocked || index < 0 || index >= tracks.length - 1}
                          aria-label={`Mover ${track.title} para baixo`}
                          title={reorderHint}
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          className="icon-btn !h-8 !w-8"
                          onClick={() => openEditTrack(track)}
                          aria-label={`Editar ${track.title}`}
                          title="Editar nome, artista ou link"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {externalLink && (
                          <a
                            className="icon-btn !h-8 !w-8"
                            href={externalLink}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Abrir ${track.title} no app original`}
                            title="Abrir no app original"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                        <button
                          className="icon-btn !h-8 !w-8 text-[var(--danger)]"
                          onClick={() => setConfirm({ kind: 'track', id: track.id, label: track.title })}
                          aria-label={`Remover ${track.title}`}
                          title="Remover faixa"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <details className="music-panel">
              <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <ChevronDown className="h-4 w-4" aria-hidden="true" /> O que fica salvo (e o que não fica)
              </summary>
              <ul className="mt-2 space-y-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
                <li>· Nome da playlist, contexto, faixa, artista e link, no banco do aparelho.</li>
                <li>· Nenhum áudio ou vídeo é baixado; nada funciona como “offline” de música.</li>
                <li>· Player embutido usa o serviço original (YouTube, Spotify, Deezer, SoundCloud, Apple), que pode pedir login.</li>
                <li>· Se a internet cair, a lista continua visível, mas o som não toca.</li>
              </ul>
            </details>
          </>
        )}

        {history.length > 0 && (
          <section className="music-panel">
            <div className="music-panel-head">
              <div>
                <p className="music-panel-kicker">Histórico</p>
                <h2 className="music-panel-title">Ouvido recentemente</h2>
              </div>
            </div>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {history.map((item) => (
                <li key={item.id} className="music-row !py-2">
                  <span className="min-w-0 flex-1 truncate text-[12.5px]">{item.title}{item.artist ? <span className="text-[var(--text-muted)]"> · {item.artist}</span> : null}</span>
                  <span className="shrink-0 rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)]">{item.playlistName}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10.5px] text-[var(--text-soft)]">Só o registro local de que você abriu o player, nenhum dado do serviço de música é lido.</p>
          </section>
        )}
      </div>


      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Editar playlist" description="Mudar nome, contexto ou descrição não altera as faixas.">
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Nome</span>
            <input className="input" value={editName} maxLength={80} onChange={(e) => setEditName(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Contexto</span>
            <select className="input" value={editContext} onChange={(e) => setEditContext(e.target.value as MusicContext)}>
              {MUSIC_CONTEXTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Descrição (opcional)</span>
            <textarea className="input min-h-[80px]" value={editDescription} maxLength={240} onChange={(e) => setEditDescription(e.target.value)} />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={editWorkoutUse} onChange={(e) => setEditWorkoutUse(e.target.checked)} />
            Usar no treino (oferecer ao iniciar um treino)
          </label>
          <div className="text-sm">
            <span className="mb-1 block font-medium">Capa (opcional)</span>
            <div className="flex items-center gap-2">
              {editing?.coverPhotoId && coverUrls[editing.id] ? (
                <img src={coverUrls[editing.id]} alt="Capa atual" className="h-12 w-12 rounded-lg object-cover" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-[var(--text-soft)]"><ImageIcon className="h-4 w-4" aria-hidden="true" /></span>
              )}
              <input type="file" accept="image/*" onChange={(e) => void changeCover(e.target.files?.[0] ?? null)} aria-label="Escolher capa" />
            </div>
            <p className="mt-1 text-[10.5px] text-[var(--text-soft)]">A imagem fica só neste aparelho (IndexedDB), como as fotos do Meu Espaço.</p>
          </div>
          {modalError && <p role="alert" className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-xs text-[var(--danger)]">{modalError}</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setEditing(null)}>Cancelar</button>
          <button className="btn-primary" onClick={() => void saveEdit()} disabled={busy || !editName.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null} Salvar
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(editingTrack)}
        onClose={() => setEditingTrack(null)}
        title="Editar faixa"
        description="Corrigir nome, artista ou link não muda a posição da faixa na playlist."
      >
        <div className="space-y-3">
          <div className="text-sm">
            <label className="mb-1 block font-medium" htmlFor="music-edit-track-title">Faixa</label>
            <input
              id="music-edit-track-title"
              className="input"
              value={editTrackTitle}
              maxLength={120}
              onChange={(e) => { setEditTrackTitle(e.target.value); setModalError(null); }}
            />
          </div>
          <div className="text-sm">
            <label className="mb-1 block font-medium" htmlFor="music-edit-track-artist">Artista (opcional)</label>
            <input
              id="music-edit-track-artist"
              className="input"
              value={editTrackArtist}
              maxLength={80}
              onChange={(e) => setEditTrackArtist(e.target.value)}
            />
          </div>
          <div className="text-sm">
            <label className="mb-1 block font-medium" htmlFor="music-edit-track-url">Link</label>
            <input
              id="music-edit-track-url"
              className="input"
              value={editTrackUrl}
              maxLength={500}
              placeholder="Cole o link do player oficial"
              aria-describedby="music-edit-track-url-hint"
              onChange={(e) => { setEditTrackUrl(e.target.value); setModalError(null); }}
            />
            <span id="music-edit-track-url-hint" className="mt-1 block text-[10.5px] text-[var(--text-soft)]">
              {editTrackUrl.trim()
                ? (embedUrl(editTrackUrl) ? 'Link reconhecido: toca no player oficial embutido.' : (safeExternalUrl(editTrackUrl) ? 'Sem player embutido: abre no app original.' : 'Este endereço não é http(s): não será usado como link.'))
                : 'Sem link, a faixa fica só como registro na lista.'}
            </span>
          </div>
          {modalError && <p role="alert" className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-xs text-[var(--danger)]">{modalError}</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setEditingTrack(null)}>Cancelar</button>
          <button className="btn-primary" onClick={() => void saveEditTrack()} disabled={busy || !editTrackTitle.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null} Salvar faixa
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.kind === 'playlist' ? 'Excluir playlist?' : 'Remover faixa?'}
        description={confirm?.kind === 'playlist'
          ? `“${confirm?.label}” e todas as faixas dela saem do aparelho. Você pode criar outra depois.`
          : `“${confirm?.label}” sai desta playlist.`}
        confirmLabel={confirm?.kind === 'playlist' ? 'Excluir playlist' : 'Remover'}
        tone="danger"
        busy={busy}
        onConfirm={() => void runConfirm()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
