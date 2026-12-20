import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';

/**
 * Música = organização de links.
 *
 * O app **não** baixa áudio, não guarda arquivos de mídia e não contorna DRM.
 * O que fica salvo é a playlist (nome, contexto, título, artista e URL); tocar
 * abre o player oficial embutido (YouTube, Spotify, Deezer, SoundCloud, Apple)
 * ou o app original. Sem rede, a lista aparece, mas nada toca.
 */

export type MusicSource = 'youtube' | 'spotify' | 'deezer' | 'soundcloud' | 'apple' | 'link';

export const MUSIC_SOURCE_PT: Record<MusicSource, string> = {
  youtube: 'YouTube',
  spotify: 'Spotify',
  deezer: 'Deezer',
  soundcloud: 'SoundCloud',
  apple: 'Apple Music',
  link: 'Link',
};

export const MUSIC_CONTEXTS = [
  { value: 'foco', label: 'Foco' },
  { value: 'estudo', label: 'Estudo' },
  { value: 'treino', label: 'Treino' },
  { value: 'dormir', label: 'Dormir' },
  { value: 'caminho', label: 'No caminho' },
  { value: 'livre', label: 'Tempo livre' },
] as const;

export type MusicContext = (typeof MUSIC_CONTEXTS)[number]['value'];

export interface MusicPlaylist {
  id: string;
  name: string;
  context: MusicContext;
  description: string;
  createdAt: string;
  updatedAt: string;
  trackCount: number;
  coverPhotoId: string | null;
}

export interface MusicTrack {
  id: string;
  playlistId: string;
  title: string;
  artist: string;
  url: string;
  source: MusicSource;
  favorite: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export function contextLabel(context: string): string {
  return MUSIC_CONTEXTS.find((item) => item.value === context)?.label ?? 'Tempo livre';
}

/** Garante um endereço utilizável sem inventar domínio. */
export function normalizeUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(value)) return `https://${value}`;
  return value;
}

export function detectSource(rawUrl: string): MusicSource {
  const url = normalizeUrl(rawUrl).toLowerCase();
  if (!url) return 'link';
  if (/(^|\/\/|\.)(youtube\.com|youtu\.be)\//.test(url)) return 'youtube';
  if (url.includes('open.spotify.com/') || url.includes('spotify.link/')) return 'spotify';
  if (url.includes('deezer.com/')) return 'deezer';
  if (url.includes('soundcloud.com/')) return 'soundcloud';
  if (url.includes('music.apple.com/')) return 'apple';
  return 'link';
}

function youtubeId(url: string): string | null {
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{6,})/i);
  return match?.[1] ?? null;
}

/** Player oficial embutido, quando existe. Nunca baixa mídia. */
export function embedUrl(rawUrl: string): string | null {
  const url = normalizeUrl(rawUrl);
  if (!url) return null;
  switch (detectSource(url)) {
    case 'youtube': {
      const id = youtubeId(url);
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    case 'spotify': {
      const match = url.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|artist)\/([\w]+)/i);
      return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}` : null;
    }
    case 'deezer': {
      const match = url.match(/deezer\.com\/(?:[a-z]{2}\/)?(track|album|playlist)\/(\d+)/i);
      return match ? `https://widget.deezer.com/widget/dark/${match[1]}/${match[2]}` : null;
    }
    case 'soundcloud':
      return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23c8a26b&auto_play=false`;
    case 'apple': {
      const match = url.match(/music\.apple\.com\/(.+)$/i);
      return match ? `https://embed.music.apple.com/${match[1]}` : null;
    }
    default:
      return null;
  }
}

/** Nome provisório para um link colado sem título. */
export function titleFromUrl(rawUrl: string): string {
  const source = detectSource(rawUrl);
  if (source === 'youtube') {
    const id = youtubeId(normalizeUrl(rawUrl));
    if (id) return `Vídeo do YouTube (${id})`;
  }
  return MUSIC_SOURCE_PT[source];
}

const mapPlaylist = (row: any): MusicPlaylist => ({
  id: String(row.id),
  name: String(row.name),
  context: (String(row.context ?? 'foco') as MusicContext),
  description: String(row.description ?? ''),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  trackCount: Number(row.track_count ?? 0),
  coverPhotoId: row.cover_photo_id ? String(row.cover_photo_id) : null,
});

const mapTrack = (row: any): MusicTrack => ({
  id: String(row.id),
  playlistId: String(row.playlist_id),
  title: String(row.title),
  artist: String(row.artist ?? ''),
  url: String(row.url ?? ''),
  source: String(row.source ?? 'link') as MusicSource,
  favorite: Number(row.favorite) === 1,
  position: Number(row.position ?? 0),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export async function listPlaylists(): Promise<MusicPlaylist[]> {
  const rows = await db.query<any>(
    `SELECT p.*, (SELECT COUNT(*) FROM music_tracks t WHERE t.playlist_id = p.id) AS track_count
     FROM music_playlists p
     ORDER BY p.updated_at DESC`,
  );
  return rows.map(mapPlaylist);
}

export interface PlaylistInput { name: string; context: MusicContext; description?: string }

export async function createPlaylist(input: PlaylistInput): Promise<string> {
  const id = createId();
  const ts = nowIso();
  await db.run(
    'INSERT INTO music_playlists (id, name, context, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [id, input.name.trim(), input.context, (input.description ?? '').trim(), ts, ts],
  );
  return id;
}

export async function setPlaylistCover(id: string, photoId: string | null): Promise<void> {
  await db.run('UPDATE music_playlists SET cover_photo_id = ?, updated_at = ? WHERE id = ?', [photoId, nowIso(), id]);
}

export async function updatePlaylist(id: string, input: PlaylistInput): Promise<void> {
  await db.run(
    'UPDATE music_playlists SET name = ?, context = ?, description = ?, updated_at = ? WHERE id = ?',
    [input.name.trim(), input.context, (input.description ?? '').trim(), nowIso(), id],
  );
}

export async function deletePlaylist(id: string): Promise<void> {
  await db.run('DELETE FROM music_tracks WHERE playlist_id = ?', [id]);
  await db.run('DELETE FROM music_playlists WHERE id = ?', [id]);
}

export async function listTracks(playlistId: string): Promise<MusicTrack[]> {
  const rows = await db.query<any>(
    'SELECT * FROM music_tracks WHERE playlist_id = ? ORDER BY favorite DESC, position ASC, created_at ASC',
    [playlistId],
  );
  return rows.map(mapTrack);
}

export interface TrackInput { playlistId: string; title: string; artist?: string; url?: string }

export async function addTrack(input: TrackInput): Promise<void> {
  const url = normalizeUrl(input.url ?? '');
  const ts = nowIso();
  const order = await db.query<any>('SELECT COALESCE(MAX(position), 0) AS max FROM music_tracks WHERE playlist_id = ?', [input.playlistId]);
  const position = Number(order[0]?.max ?? 0) + 1;
  await db.run(
    `INSERT INTO music_tracks (id, playlist_id, title, artist, url, source, favorite, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    [createId(), input.playlistId, input.title.trim(), (input.artist ?? '').trim(), url, detectSource(url), position, ts, ts],
  );
  await db.run('UPDATE music_playlists SET updated_at = ? WHERE id = ?', [ts, input.playlistId]);
}

export async function deleteTrack(id: string): Promise<void> {
  await db.run('DELETE FROM music_tracks WHERE id = ?', [id]);
}

export async function toggleFavorite(id: string): Promise<void> {
  const rows = await db.query<any>('SELECT favorite FROM music_tracks WHERE id = ? LIMIT 1', [id]);
  if (!rows[0]) return;
  await db.run('UPDATE music_tracks SET favorite = ?, updated_at = ? WHERE id = ?', [Number(rows[0].favorite) === 1 ? 0 : 1, nowIso(), id]);
}

/** Texto simples da playlist para copiar (sem mídia, sem link de download). */
export function playlistAsText(name: string, tracks: MusicTrack[]): string {
  const lines = tracks.map((track, index) => `${index + 1}. ${track.title}${track.artist ? ` — ${track.artist}` : ''}${track.url ? `\n   ${track.url}` : ''}`);
  return [`${name}`, '', ...lines].join('\n');
}


/* ---------------------- histórico e favoritas ---------------------- */

export interface PlayedTrack {
  id: string;
  title: string;
  artist: string;
  playlistName: string;
  playedAt: string;
}

export async function recordPlay(track: MusicTrack, playlistName: string): Promise<void> {
  await db.run(
    'INSERT INTO music_plays (id, track_id, playlist_id, played_at) VALUES (?, ?, ?, ?)',
    [createId(), track.id, track.playlistId, nowIso()],
  );
  // Histórico curto: mantém as 200 últimas reproduções.
  await db.run('DELETE FROM music_plays WHERE id NOT IN (SELECT id FROM music_plays ORDER BY played_at DESC LIMIT 200)');
  void playlistName;
}

export async function listRecentPlays(limit = 8): Promise<PlayedTrack[]> {
  const rows = await db.query<any>(
    `SELECT p.id, p.played_at, t.title, t.artist, pl.name AS playlist_name
     FROM music_plays p
     JOIN music_tracks t ON t.id = p.track_id
     LEFT JOIN music_playlists pl ON pl.id = p.playlist_id
     ORDER BY p.played_at DESC
     LIMIT ?`,
    [limit],
  );
  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    artist: String(row.artist ?? ''),
    playlistName: String(row.playlist_name ?? ''),
    playedAt: String(row.played_at),
  }));
}

export interface FavoriteTrack extends MusicTrack { playlistName: string }

export async function listFavoriteTracks(): Promise<FavoriteTrack[]> {
  const rows = await db.query<any>(
    `SELECT t.*, p.name AS playlist_name
     FROM music_tracks t
     LEFT JOIN music_playlists p ON p.id = t.playlist_id
     WHERE t.favorite = 1
     ORDER BY t.updated_at DESC
     LIMIT 200`,
  );
  return rows.map((row) => ({ ...mapTrack(row), playlistName: String(row.playlist_name ?? '') }));
}
