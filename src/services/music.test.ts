import { describe, expect, it } from 'vitest';
import { contextLabel, detectSource, embedUrl, normalizeUrl, playlistAsText, titleFromUrl, type MusicTrack } from './music';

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
    expect(playlistAsText('Foco', [track])).toContain('1. Sol — Banda');
  });
});
