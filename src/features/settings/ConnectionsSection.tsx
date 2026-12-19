import { useEffect, useState } from 'react';
import { CloudSun, Globe2, Loader2, MapPin, PartyPopper, TrendingUp } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  CURRENCY_LABEL, INTEGRATION_PRIVACY_NOTE, buildGeoLabel, currencyHeadline, fetchCurrency, fetchHolidays,
  fetchWeather, findHoliday, geocodeCity, parseIntegrationSettings, weatherHeadline,
  type CurrencyInfo, type GeoResult, type WeatherInfo,
} from '@/services/integrations';
import { todayISO } from '@/utils/date';

/**
 * Conexões opcionais (clima e feriados). Desligadas por padrão; se a internet
 * falhar o app continua funcionando com a última resposta guardada.
 */
export function ConnectionsSection() {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const settings = parseIntegrationSettings(values);

  const [cityQuery, setCityQuery] = useState(settings.city);
  const [geo, setGeo] = useState<GeoResult | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [holiday, setHoliday] = useState<string | null>(null);
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [currency, setCurrency] = useState<CurrencyInfo | null>(null);
  const [currencyBusy, setCurrencyBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => { setCityQuery(settings.city); }, [settings.city]);

  const toggleWeather = async (next: boolean) => {
    await setSetting('integration_weather', String(next));
    if (next) void loadWeather();
  };

  const toggleCurrency = async (next: boolean) => {
    await setSetting('integration_currency', String(next));
    if (next) void loadCurrency();
  };

  const toggleHolidays = async (next: boolean) => {
    await setSetting('integration_holidays', String(next));
    if (next) void loadHolidays();
  };

  const loadCurrency = async () => {
    setCurrencyBusy(true);
    try {
      setCurrency(await fetchCurrency());
    } finally { setCurrencyBusy(false); }
  };

  const loadWeather = async () => {
    setWeatherBusy(true);
    try {
      const info = await fetchWeather(settings);
      setWeather(info);
      if (!info) setMessage('Não foi possível consultar o clima agora. O app segue funcionando sem isso.');
    } finally { setWeatherBusy(false); }
  };

  const loadHolidays = async () => {
    setHolidayBusy(true);
    try {
      const year = Number(todayISO().slice(0, 4));
      const list = await fetchHolidays(year);
      const today = findHoliday(list, todayISO());
      setHoliday(today ? today.name : `Nenhum feriado nacional hoje (${list.length} no calendário de ${year}).`);
    } finally { setHolidayBusy(false); }
  };

  const searchCity = async () => {
    setGeoBusy(true);
    setMessage(null);
    try {
      const result = await geocodeCity(cityQuery);
      if (!result) { setMessage('Cidade não encontrada. Tente "Camaçari" ou "Salvador".'); return; }
      setGeo(result);
    } finally { setGeoBusy(false); }
  };

  const useCity = async (result: GeoResult) => {
    const label = buildGeoLabel(result);
    await setSetting('integration_city', label);
    await setSetting('integration_lat', String(result.lat));
    await setSetting('integration_lon', String(result.lon));
    setGeo(null);
    setCityQuery(label);
    setMessage(`Cidade atualizada para ${label}.`);
    setWeather(null);
  };

  return (
    <section className="card p-5 lg:col-span-2">
      <div className="flex items-center gap-2">
        <Globe2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
        <p className="section-title">Conexões</p>
      </div>
      <h2 className="mt-2 text-lg font-semibold">Informações da internet (opcional)</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--text-muted)]">
        Duas ajudas externas, sem conta e sem chave de API. Se a internet falhar, o app usa a última resposta guardada e continua normal.
        {settings.weather ? ' O clima em dias de aula ajuda a decidir sobre a caminhada e o deslocamento.' : ''}
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={settings.weather} onChange={(e) => void toggleWeather(e.target.checked)} />
            <span>
              <span className="flex items-center gap-1.5 font-medium"><CloudSun className="h-4 w-4" aria-hidden="true" /> Clima do dia</span>
              <span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">Mostra no painel se vai chover no horário da caminhada e da saída. Fonte: Open-Meteo.</span>
            </span>
          </label>

          {settings.weather && (
            <div className="mt-3 space-y-2">
              <label className="block">
                <span className="label">Cidade</span>
                <div className="flex gap-2">
                  <input
                    className="input" maxLength={80} value={cityQuery} placeholder="Ex.: Camaçari"
                    onChange={(e) => setCityQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void searchCity(); } }}
                  />
                  <button className="btn-secondary shrink-0 px-3" onClick={() => void searchCity()} disabled={geoBusy}>
                    {geoBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MapPin className="h-4 w-4" aria-hidden="true" />}
                    <span className="sr-only sm:not-sr-only">Buscar</span>
                  </button>
                </div>
              </label>
              <p className="text-[11px] text-[var(--text-soft)]">Em uso: {settings.city}</p>
              {geo && (
                <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-elev)] p-2.5 text-xs">
                  <p>{buildGeoLabel(geo)}</p>
                  <button className="btn-primary mt-2 !min-h-8 text-xs" onClick={() => void useCity(geo)}>Usar esta cidade</button>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn-ghost !min-h-8 text-xs" onClick={() => void loadWeather()} disabled={weatherBusy}>
                  {weatherBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null} Testar agora
                </button>
                {weather && (
                  <span className="badge badge-neutral">
                    {weatherHeadline(weather) ?? `${weather.tempMin}°C – ${weather.tempMax}°C${weather.stale ? ' (guardado)' : ''}`}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={settings.holidays} onChange={(e) => void toggleHolidays(e.target.checked)} />
            <span>
              <span className="flex items-center gap-1.5 font-medium"><PartyPopper className="h-4 w-4" aria-hidden="true" /> Feriados nacionais</span>
              <span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">Em feriado o painel troca a rotina letiva por um dia leve, sem cobrar aula. Fonte: BrasilAPI.</span>
            </span>
          </label>
          {settings.holidays && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className="btn-ghost !min-h-8 text-xs" onClick={() => void loadHolidays()} disabled={holidayBusy}>
                {holidayBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null} Conferir hoje
              </button>
              {holiday && <span className="text-xs text-[var(--text-muted)]">{holiday}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={settings.currency} onChange={(e) => void toggleCurrency(e.target.checked)} />
          <span>
            <span className="flex items-center gap-1.5 font-medium"><TrendingUp className="h-4 w-4" aria-hidden="true" /> Câmbio informativo</span>
            <span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">Mostra dólar e euro em reais em Finanças, com um conversor rápido. Fonte: AwesomeAPI. Não converte valores já lançados.</span>
          </span>
        </label>
        {settings.currency && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className="btn-ghost !min-h-8 text-xs" onClick={() => void loadCurrency()} disabled={currencyBusy}>
              {currencyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null} Atualizar cotação
            </button>
            {currency?.rates.map((rate) => (
              <span key={rate.code} className="badge badge-neutral">
                {CURRENCY_LABEL[rate.code] ?? rate.code} R$ {rate.bid.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                {rate.pct !== null && ` (${rate.pct > 0 ? '+' : ''}${rate.pct.toFixed(2)}%)`}
              </span>
            ))}
            {!currency && !currencyBusy && <span className="text-xs text-[var(--text-muted)]">Sem dados ainda.</span>}
            {currency?.stale && <span className="badge badge-warn">dados guardados</span>}
          </div>
        )}
      </div>

      <p className="mt-3 text-[11px] leading-5 text-[var(--text-soft)]">{INTEGRATION_PRIVACY_NOTE}</p>
      {message && <p className="mt-2 text-xs text-[var(--ok)]" role="status">{message}</p>}
    </section>
  );
}
