import { describe, expect, it } from 'vitest';
import { formatBytes, storageLabel } from './bytes';

describe('formatBytes', () => {
  it('lida com zero e valores inválidos', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-10)).toBe('0 B');
    expect(formatBytes(Number.NaN)).toBe('0 B');
  });

  it('usa a unidade certa', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
  });
});

describe('storageLabel', () => {
  it('mostra uso, cota e porcentagem', () => {
    expect(storageLabel(1024 * 1024, 100 * 1024 * 1024, 1)).toBe('1 MB de 100 MB (1%)');
  });

  it('sem cota, mostra só o uso', () => {
    expect(storageLabel(2048, 0, null)).toBe('2 KB');
  });
});
