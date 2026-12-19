/**
 * Integrações opcionais com APIs públicas.
 *
 * Princípios:
 * - Desligadas por padrão. O app continua 100% local sem elas.
 * - Só saem dados que não identificam você: coordenadas da cidade escolhida e o
 *   ano do calendário. Nunca tarefas, notas, notas escolares ou diário.
 * - Tudo é cacheado; se a internet cair, a última resposta é usada (marcada
 *   como "desatualizada") e o app segue funcionando.
 */

import { isValidISODate } from '@/utils/date';

export interface IntegrationSettings {
  weather: boolean;
  holidays: boolean;
  currency: boolean;
  city: string;
  lat: number;
  lon: number;
}

/** Local padrão: Dias d'Ávila (BA). Pode ser trocado nas Configurações. */
export const DEFAULT_CITY = { city: "Dias d'Ávila, BA", lat: -12.6167, lon: -38.3 };

export function parseIntegrationSettings(values: Record<string, string | undefined>): IntegrationSettings {
  const lat = Number(values.integration_lat);
  const lon = Number(values.integration_lon);
  return {
    weather: values.integration_weather === 'true',
    holidays: values.integration_holidays === 'true',
    currency: values.integration_currency === 'true',
    city: values.integration_city?.trim() || DEFAULT_CITY.city,
    lat: Number.isFinite(lat) && lat !== 0 ? lat : DEFAULT_CITY.lat,
    lon: Number.isFinite(lon) && lon !== 0 ? lon : DEFAULT_CITY.lon,
  };
}

export const INTEGRATION_PRIVACY_NOTE =
  'Só enviamos a coordenada da cidade e o ano do calendário. Nenhuma tarefa, nota ou registro seu sai do aparelho.';

/* ----------------------------- cache local ----------------------------- */

const CACHE_PREFIX = 'integration_cache:';
const WEATHER_TTL_MS = 60 * 60 * 1000; // 1 hora
const HOLIDAY_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

interface CacheEntry<T> { at: number; value: T }

function readCache<T>(key: string): CacheEntry<T> | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.at !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch { /* sem espaço: segue sem cache */ }
}

async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------- clima -------------------------------- */

export interface WeatherInfo {
  tempMax: number | null;
  tempMin: number | null;
  rainProb: number | null;
  /** Primeira hora do dia com chance alta de chuva (HH:mm) e o percentual. */
  rainAt: { time: string; prob: number } | null;
  fetchedAt: number;
  stale: boolean;
}

interface OpenMeteoResponse {
  daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: number[] };
  hourly?: { time?: string[]; precipitation_probability?: number[] };
}

export function summarizeWeather(data: OpenMeteoResponse, fetchedAt = Date.now(), stale = false): WeatherInfo {
  const tempMax = data.daily?.temperature_2m_max?.[0] ?? null;
  const tempMin = data.daily?.temperature_2m_min?.[0] ?? null;
  const rainProb = data.daily?.precipitation_probability_max?.[0] ?? null;
  const times = data.hourly?.time ?? [];
  const probs = data.hourly?.precipitation_probability ?? [];
  let rainAt: WeatherInfo['rainAt'] = null;
  for (let i = 0; i < times.length && i < probs.length; i++) {
    const prob = Number(probs[i]);
    if (Number.isFinite(prob) && prob >= 50) {
      rainAt = { time: String(times[i]).slice(11, 16), prob };
      break;
    }
  }
  return {
    tempMax: tempMax === null ? null : Math.round(tempMax),
    tempMin: tempMin === null ? null : Math.round(tempMin),
    rainProb: rainProb === null ? null : Math.round(rainProb),
    rainAt,
    fetchedAt,
    stale,
  };
}

export async function fetchWeather(settings: Pick<IntegrationSettings, 'lat' | 'lon'>, now = Date.now()): Promise<WeatherInfo | null> {
  const key = `weather:${settings.lat.toFixed(3)},${settings.lon.toFixed(3)}`;
  const cached = readCache<WeatherInfo>(key);
  if (cached && now - cached.at < WEATHER_TTL_MS) return { ...cached.value, stale: false };
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${settings.lat}&longitude=${settings.lon}`
    + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&hourly=precipitation_probability&timezone=America%2FBahia&forecast_days=1';
  try {
    const data = (await fetchJson(url)) as OpenMeteoResponse;
    const info = summarizeWeather(data, now, false);
    writeCache(key, info);
    return info;
  } catch {
    if (cached) return { ...cached.value, stale: true };
    return null;
  }
}

/* ------------------------------ feriados ------------------------------- */

export interface HolidayInfo { date: string; name: string; type?: string }

/** Mantém só os feriados nacionais que realmente aparecem no calendário. */
export function normalizeHolidays(raw: unknown): HolidayInfo[] {
  if (!Array.isArray(raw)) return [];
  const holidays: HolidayInfo[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const date = typeof o.date === 'string' ? o.date.slice(0, 10) : '';
    const name = typeof o.name === 'string' ? o.name.trim() : '';
    if (!isValidISODate(date) || !name) continue;
    holidays.push({ date, name, type: typeof o.type === 'string' ? o.type : undefined });
  }
  return holidays;
}

export function findHoliday(holidays: HolidayInfo[], date: string): HolidayInfo | null {
  return holidays.find((h) => h.date === date) ?? null;
}

export async function fetchHolidays(year: number, now = Date.now()): Promise<HolidayInfo[]> {
  const key = `holidays:${year}`;
  const cached = readCache<HolidayInfo[]>(key);
  if (cached && now - cached.at < HOLIDAY_TTL_MS) return cached.value;
  try {
    const data = await fetchJson(`https://brasilapi.com.br/api/feriados/v1/${year}`);
    const holidays = normalizeHolidays(data);
    writeCache(key, holidays);
    return holidays;
  } catch {
    return cached?.value ?? [];
  }
}

/* ----------------------------- geocoding ------------------------------- */

export interface GeoResult { name: string; admin1?: string; country?: string; lat: number; lon: number }

export function buildGeoLabel(result: GeoResult): string {
  return [result.name, result.admin1, result.country].filter(Boolean).join(', ');
}

export async function geocodeCity(query: string): Promise<GeoResult | null> {
  const term = query.trim();
  if (term.length < 2) return null;
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=1&language=pt&format=json`;
  try {
    const data = (await fetchJson(url)) as { results?: Array<Record<string, unknown>> };
    const first = data.results?.[0];
    if (!first) return null;
    const lat = Number(first.latitude);
    const lon = Number(first.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return {
      name: String(first.name ?? term),
      admin1: first.admin1 ? String(first.admin1) : undefined,
      country: first.country ? String(first.country) : undefined,
      lat,
      lon,
    };
  } catch {
    return null;
  }
}

/** Frase curta para o painel ("Chuva por volta das 15h", "31°C à tarde"). */
export function weatherHeadline(weather: WeatherInfo | null): string | null {
  if (!weather) return null;
  if (weather.rainAt) return `Chuva provável por volta das ${weather.rainAt.time} (${weather.rainAt.prob}%)`;
  if (weather.rainProb !== null && weather.rainProb >= 40) return `${weather.rainProb}% de chance de chuva hoje`;
  if (weather.tempMax !== null && weather.tempMax >= 32) return `Calor: máxima de ${weather.tempMax}°C`;
  if (weather.tempMin !== null && weather.tempMin <= 15) return `Frio: mínima de ${weather.tempMin}°C`;
  return null;
}

/* ------------------------------- câmbio -------------------------------- */

export interface CurrencyRate {
  /** Moeda de origem (USD, EUR). */
  code: string;
  /** Quanto vale 1 unidade em reais. */
  bid: number;
  /** Variação do dia em %, quando a fonte informa. */
  pct: number | null;
}

export interface CurrencyInfo {
  rates: CurrencyRate[];
  fetchedAt: number;
  stale: boolean;
}

const CURRENCY_TTL_MS = 30 * 60 * 1000; // 30 minutos

/** Lê a resposta da AwesomeAPI (no formato USDBRL/EURBRL) sem confiar no formato. */
export function summarizeCurrency(raw: unknown, fetchedAt = Date.now(), stale = false): CurrencyInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const rates: CurrencyRate[] = [];
  for (const key of ['USDBRL', 'EURBRL'] as const) {
    const entry = (raw as Record<string, unknown>)[key];
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const bid = Number(item.bid);
    if (!Number.isFinite(bid) || bid <= 0) continue;
    const pctRaw = Number(item.pctChange);
    rates.push({
      code: typeof item.code === 'string' && item.code ? item.code : key.slice(0, 3),
      bid: Math.round(bid * 100) / 100,
      pct: Number.isFinite(pctRaw) ? pctRaw : null,
    });
  }
  if (rates.length === 0) return null;
  return { rates, fetchedAt, stale };
}

export async function fetchCurrency(now = Date.now()): Promise<CurrencyInfo | null> {
  const key = 'currency:brl';
  const cached = readCache<CurrencyInfo>(key);
  if (cached && now - cached.at < CURRENCY_TTL_MS) return { ...cached.value, stale: false };
  try {
    const data = await fetchJson('https://economia.awesomeapi.com.br/last/USD-BRL,EUR-BRL');
    const info = summarizeCurrency(data, now, false);
    if (!info) return cached?.value ?? null;
    writeCache(key, info);
    return info;
  } catch {
    return cached ? { ...cached.value, stale: true } : null;
  }
}

export const CURRENCY_LABEL: Record<string, string> = { USD: 'Dólar', EUR: 'Euro' };

/** Texto curto de câmbio para o painel ("US$ 1 = R$ 5,43"). */
export function currencyHeadline(info: CurrencyInfo | null): string | null {
  const usd = info?.rates.find((r) => r.code === 'USD');
  if (!usd) return null;
  return `US$ 1 = ${usd.bid.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`;
}
