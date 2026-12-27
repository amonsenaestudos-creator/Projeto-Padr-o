import { describe, expect, it } from 'vitest';
import {
  contextLabel, detectSource, embedUrl, findTrackByUrl, moveTrackInList, normalizeUrl, playlistAsText, safeExternalUrl, titleFromUrl, type MusicTrack,
} from './music';

describe('música: links e players', () => {
  it('normaliza endereços sem inventar domínio', () => {
    expect(normalizeUrl('  https://youtu.be/abc123  ')).toBe('https://youtu.be/abc123');
    expect(normalizeUrl('open.spotify.com/track/1')).toBe('https://open.spotify.com/track/1');
    expect(normalizeUrl('ontem à noite')).toBe('ontem à noite');
  });

  it('reconhece a origem pelo link', () => {
    expect(detectSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('youtube');
    expect(detectSource('https://youtu.be/dQw4w9WgXcQ')).toBe('youtube');
    expect(detectSource('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC')).toBe('spotify');
    expect(detectSource('https://www.deezer.com/track/3135556')).toBe('deezer');
    expect(detectSource('https://soundcloud.com/artist/track')).toBe('soundcloud');
    expect(detectSource('https://music.apple.com/br/album/x/1')).toBe('apple');
    expect(detectSource('https://exemplo.com/playlist')).toBe('link');
  });

  it('monta o player oficial sem baixar mídia', () => {
    expect(embedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(embedUrl('https://open.spotify.com/intl-pt/track/4uLU6hMCjMI75M1A2tKUQC?si=1')).toBe('https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC');
    expect(embedUrl('https://www.deezer.com/track/3135556')).toBe('https://widget.deezer.com/widget/dark/track/3135556');
    expect(embedUrl('https://soundcloud.com/artist/track')).toContain('w.soundcloud.com/player/?url=');
    expect(embedUrl('https://music.apple.com/br/album/x/1')).toBe('https://embed.music.apple.com/br/album/x/1');
    expect(embedUrl('https://exemplo.com/playlist')).toBeNull();
  });

  it('não inventa título além do necessário', () => {
    expect(titleFromUrl('https://exemplo.com/x')).toBe('Link');
    expect(titleFromUrl('https://youtu.be/dQw4w9WgXcQ')).toContain('dQw4w9WgXcQ');
  });

  it('rotula contexto e exporta texto', () => {
    expect(contextLabel('treino')).toBe('Treino');
    expect(contextLabel('qualquer')).toBe('Tempo livre');
    const track: MusicTrack = {
      id: 't', playlistId: 'p', title: 'Sol', artist: 'Banda', url: 'https://x.com/1', source: 'link',
      favorite: true, position: 1, createdAt: '2026-01-01', updatedAt: '2026-01-01',
    };
    expect(playlistAsText('Foco', [track])).toContain('1. Sol, Banda');
  });
});

describe('música: links seguros', () => {
  it('descarta esquemas que não sejam http(s) em vez de guardar como link', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBe('');
    expect(normalizeUrl('JavaScript:alert(1)')).toBe('');
    expect(normalizeUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(normalizeUrl('file:///C:/segredo.txt')).toBe('');
    expect(normalizeUrl('mailto:alguem@exemplo.com')).toBe('');
    expect(normalizeUrl('https://open.spotify.com/track/1')).toBe('https://open.spotify.com/track/1');
    expect(normalizeUrl('youtu.be/abc123')).toBe('https://youtu.be/abc123');
  });

  it('só libera href para endereço http(s)', () => {
    expect(safeExternalUrl('https://youtu.be/abc123')).toBe('https://youtu.be/abc123');
    expect(safeExternalUrl('open.spotify.com/track/1')).toBe('https://open.spotify.com/track/1');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,x')).toBeNull();
    expect(safeExternalUrl('ontem à noite')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
  });

  it('não monta player embutido para esquema perigoso', () => {
    expect(embedUrl('javascript:alert(1)')).toBeNull();
    expect(embedUrl('data:text/html,<iframe src=x>')).toBeNull();
  });
});

describe('música: link repetido e ordem manual', () => {
  const base = { id: 't1', title: 'Sol', url: 'https://youtu.be/abc123' };

  it('encontra faixa com o mesmo link depois de normalizar', () => {
    const tracks = [base, { id: 't2', title: 'Lua', url: 'https://open.spotify.com/track/1' }];
    expect(findTrackByUrl(tracks, '  https://youtu.be/abc123 ')?.id).toBe('t1');
    expect(findTrackByUrl(tracks, 'open.spotify.com/track/1')?.id).toBe('t2');
    expect(findTrackByUrl(tracks, 'https://youtu.be/outro')).toBeNull();
  });

  it('ignora a própria faixa ao editar e não acusa faixas sem link', () => {
    const tracks = [base, { id: 't2', title: 'Sem link', url: '' }, { id: 't3', title: 'Também sem', url: '' }];
    expect(findTrackByUrl(tracks, 'https://youtu.be/abc123', 't1')).toBeNull();
    expect(findTrackByUrl(tracks, '')).toBeNull();
    expect(findTrackByUrl(tracks, '   ')).toBeNull();
  });

  it('move uma faixa uma casa para cima ou para baixo', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(moveTrackInList(list, 'c', 'up')?.map((item) => item.id)).toEqual(['a', 'c', 'b']);
    expect(moveTrackInList(list, 'a', 'down')?.map((item) => item.id)).toEqual(['b', 'a', 'c']);
    // Não altera a lista original.
    expect(list.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('não move além dos limites nem some com faixa inexistente', () => {
    const list = [{ id: 'a' }, { id: 'b' }];
    expect(moveTrackInList(list, 'a', 'up')).toBeNull();
    expect(moveTrackInList(list, 'b', 'down')).toBeNull();
    expect(moveTrackInList(list, 'x', 'up')).toBeNull();
    expect(moveTrackInList([], 'a', 'down')).toBeNull();
  });
});
