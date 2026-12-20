export interface IntegrationState {
  connectedAt?: string;
  lastUsedAt?: string;
  lastSyncAt?: string;
  lastError?: string | null;
  /** Dado público digitado pelo usuário (ex.: login do GitHub), se houver. */
  handle?: string;
}

export type IntegrationStates = Record<string, IntegrationState>;

export const INTEGRATION_STATES_KEY = 'integration_states';
/** Cache das APIs públicas (clima/feriados/câmbio) — apagado ao revogar. */
export const INTEGRATION_CACHE_PREFIX = 'integration_cache:';

export function parseIntegrationStates(raw: string | undefined | null): IntegrationStates {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: IntegrationStates = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Record<string, unknown>;
      out[key] = {
        connectedAt: typeof entry.connectedAt === 'string' ? entry.connectedAt : undefined,
        lastUsedAt: typeof entry.lastUsedAt === 'string' ? entry.lastUsedAt : undefined,
        lastSyncAt: typeof entry.lastSyncAt === 'string' ? entry.lastSyncAt : undefined,
        lastError: typeof entry.lastError === 'string' ? entry.lastError : null,
        handle: typeof entry.handle === 'string' ? entry.handle : undefined,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeIntegrationStates(states: IntegrationStates): string {
  return JSON.stringify(states);
}

export function touchState(states: IntegrationStates, id: string, patch: IntegrationState): IntegrationStates {
  return { ...states, [id]: { ...states[id], ...patch } };
}

export function clearIntegrationCache(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(INTEGRATION_CACHE_PREFIX)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch { /* sem localStorage */ }
}

export function disconnectIntegration(states: IntegrationStates, id: string): IntegrationStates {
  const next = { ...states };
  delete next[id];
  clearIntegrationCache();
  return next;
}

/** Login do GitHub: sem espaços, sem URL, máximo 39 caracteres. */
export function normalizeGithubLogin(raw: string): string {
  const value = raw.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/.*$/, '').replace(/^@/, '');
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(value) ? value : '';
}
