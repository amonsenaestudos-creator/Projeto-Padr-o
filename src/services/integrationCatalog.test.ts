import { describe, expect, it } from 'vitest';
import { INTEGRATIONS, MODE_PT, integrationsByCategory } from './integrationCatalog';
import { disconnectIntegration, normalizeGithubLogin, parseIntegrationStates, serializeIntegrationStates, touchState } from './integrationState';

describe('catálogo de integrações', () => {
  it('não promete OAuth nem chave no frontend', () => {
    const withBackend = INTEGRATIONS.filter((item) => item.mode === 'requires-backend');
    expect(withBackend.length).toBeGreaterThan(0);
    for (const item of withBackend) expect(item.requires).toBeTruthy();
    for (const item of INTEGRATIONS) expect(item.permissions.length).toBeGreaterThan(10);
  });

  it('agrupa por categoria sem perder itens', () => {
    const groups = integrationsByCategory();
    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    expect(total).toBe(INTEGRATIONS.length);
  });

  it('todo modo tem rótulo', () => {
    for (const item of INTEGRATIONS) expect(MODE_PT[item.mode]).toBeTruthy();
  });
});

describe('estado das integrações', () => {
  it('lê estado salvo com tolerância a lixo', () => {
    expect(parseIntegrationStates('nada')).toEqual({});
    expect(parseIntegrationStates('[]')).toEqual({});
    expect(parseIntegrationStates(JSON.stringify({ github: { handle: 'ana', lastError: null } }))).toEqual({ github: { handle: 'ana', lastError: null, connectedAt: undefined, lastUsedAt: undefined, lastSyncAt: undefined } });
  });

  it('atualiza e desconecta', () => {
    const first = touchState({}, 'github', { handle: 'ana', lastUsedAt: '2026-03-10T10:00:00Z' });
    expect(first.github?.handle).toBe('ana');
    const roundTrip = parseIntegrationStates(serializeIntegrationStates(first));
    expect(roundTrip.github?.lastUsedAt).toBe('2026-03-10T10:00:00Z');
    expect(disconnectIntegration(first, 'github')).toEqual({});
  });

  it('normaliza login do GitHub', () => {
    expect(normalizeGithubLogin('https://github.com/ana-silva')).toBe('ana-silva');
    expect(normalizeGithubLogin('@ana')).toBe('ana');
    expect(normalizeGithubLogin('nome com espaço')).toBe('');
    expect(normalizeGithubLogin('a'.repeat(40))).toBe('');
  });
});
