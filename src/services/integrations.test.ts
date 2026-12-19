import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CITY, buildGeoLabel, findHoliday, normalizeHolidays, parseIntegrationSettings, summarizeWeather,
  weatherHeadline,
} from './integrations';

describe('integrações · configurações', () => {
  it('vem tudo desligado por padrão e usa a cidade padrão', () => {
    const settings = parseIntegrationSettings({});
    expect(settings.weather).toBe(false);
    expect(settings.holidays).toBe(false);
    expect(settings.city).toBe(DEFAULT_CITY.city);
    expect(settings.lat).toBeCloseTo(DEFAULT_CITY.lat, 3);
  });

  it('lê coordenadas válidas salvas pelo usuário', () => {
    const settings = parseIntegrationSettings({
      integration_weather: 'true',
      integration_city: 'Salvador, Bahia, Brasil',
      integration_lat: '-12.97',
      integration_lon: '-38.5',
    });
    expect(settings.weather).toBe(true);
    expect(settings.holidays).toBe(false);
    expect(settings.lat).toBeCloseTo(-12.97, 2);
    expect(settings.lon).toBeCloseTo(-38.5, 2);
  });

  it('ignora coordenadas inválidas', () => {
    const settings = parseIntegrationSettings({ integration_lat: 'abc', integration_lon: '' });
    expect(settings.lat).toBeCloseTo(DEFAULT_CITY.lat, 3);
    expect(settings.lon).toBeCloseTo(DEFAULT_CITY.lon, 3);
  });
});

describe('integrações · clima', () => {
  it('resume temperaturas e a primeira hora com chuva provável', () => {
    const info = summarizeWeather({
      daily: { temperature_2m_max: [31.4], temperature_2m_min: [22.2], precipitation_probability_max: [80] },
      hourly: {
        time: ['2026-12-19T06:00', '2026-12-19T15:00', '2026-12-19T18:00'],
        precipitation_probability: [10, 70, 85],
      },
    });
    expect(info.tempMax).toBe(31);
    expect(info.tempMin).toBe(22);
    expect(info.rainProb).toBe(80);
    expect(info.rainAt).toEqual({ time: '15:00', prob: 70 });
  });

  it('funciona com resposta vazia sem quebrar', () => {
    const info = summarizeWeather({});
    expect(info.tempMax).toBeNull();
    expect(info.rainAt).toBeNull();
    expect(weatherHeadline(info)).toBeNull();
  });

  it('escreve uma frase curta para o painel', () => {
    const info = summarizeWeather({
      daily: { temperature_2m_max: [29], temperature_2m_min: [21], precipitation_probability_max: [20] },
      hourly: { time: ['2026-12-19T16:00'], precipitation_probability: [60] },
    });
    expect(weatherHeadline(info)).toContain('Chuva provável');
    expect(weatherHeadline({ ...info, rainAt: null, rainProb: 45 })).toContain('45%');
    expect(weatherHeadline({ ...info, rainAt: null, rainProb: 5, tempMax: 34 })).toContain('34');
  });
});

describe('integrações · feriados', () => {
  it('normaliza e descarta entradas inválidas', () => {
    const holidays = normalizeHolidays([
      { date: '2026-01-01', name: 'Confraternização Universal', type: 'national' },
      { date: '2026-13-40', name: 'Data impossível' },
      { name: 'Sem data' },
      null,
      { date: '2026-04-21', name: 'Tiradentes' },
    ]);
    expect(holidays).toHaveLength(2);
    expect(holidays[0]?.date).toBe('2026-01-01');
    expect(findHoliday(holidays, '2026-04-21')?.name).toBe('Tiradentes');
    expect(findHoliday(holidays, '2026-05-01')).toBeNull();
  });

  it('aceita resposta inesperada', () => {
    expect(normalizeHolidays(undefined)).toEqual([]);
    expect(normalizeHolidays('erro')).toEqual([]);
  });
});

describe('integrações · geocoding', () => {
  it('monta um rótulo legível da cidade', () => {
    expect(buildGeoLabel({ name: "Dias d'Ávila", admin1: 'Bahia', country: 'Brasil', lat: -12.6, lon: -38.3 }))
      .toBe("Dias d'Ávila, Bahia, Brasil");
    expect(buildGeoLabel({ name: 'Salvador', lat: -12.9, lon: -38.5 })).toBe('Salvador');
  });
});
