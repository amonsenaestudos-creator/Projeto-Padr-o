import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { CURRENCY_LABEL, fetchCurrency, parseIntegrationSettings, type CurrencyInfo } from '@/services/integrations';
import { cn } from '@/utils/date';

/**
 * Câmbio informativo (opcional). Só aparece se a pessoa ligar em
 * Configurações → Conexões. Não altera nenhum valor já lançado.
 */
export function CurrencyCard() {
  const values = useSettingsStore((s) => s.values);
  const settings = parseIntegrationSettings(values);
  const [info, setInfo] = useState<CurrencyInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('1');

  const load = async () => {
    setBusy(true);
    try { setInfo(await fetchCurrency()); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    if (!settings.currency) { setInfo(null); return; }
    let alive = true;
    void fetchCurrency().then((data) => { if (alive) setInfo(data); }).catch(() => undefined);
    return () => { alive = false; };
  }, [settings.currency]);

  const parsed = useMemo(() => {
    const value = Number(amount.replace(',', '.'));
    return Number.isFinite(value) && value > 0 ? value : 0;
  }, [amount]);

  if (!settings.currency) return null;

  return (
    <section className="card p-4" aria-label="Câmbio informativo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
          <TrendingUp className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Câmbio de hoje
        </p>
        <button className="btn-ghost !min-h-7 !px-2 text-[11px]" onClick={() => void load()} disabled={busy} aria-label="Atualizar cotação">
          <RefreshCw className={cn('h-3 w-3', busy && 'animate-spin')} aria-hidden="true" /> atualizar
        </button>
      </div>

      {info ? (
        <>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            {info.rates.map((rate) => (
              <p key={rate.code} className="text-sm tabular">
                <span className="text-[var(--text-muted)]">{CURRENCY_LABEL[rate.code] ?? rate.code}</span>{' '}
                <span className="font-semibold">R$ {rate.bid.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                {rate.pct !== null && (
                  <span className={cn('ml-1 text-[11px]', rate.pct >= 0 ? 'text-[var(--ok)]' : 'text-[var(--danger)]')}>
                    {rate.pct > 0 ? '+' : ''}{rate.pct.toFixed(2)}%
                  </span>
                )}
              </p>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">US$</span>
              <input
                className="input !h-8 !w-20 !py-1 text-center text-xs tabular" inputMode="decimal"
                value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Valor em dólares"
              />
            </label>
            <span className="text-[var(--text-muted)]">=</span>
            <span className="font-semibold tabular">
              {info.rates[0] ? (parsed * info.rates[0].bid).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'}
            </span>
          </div>
          <p className="mt-2 text-[10.5px] leading-4 text-[var(--text-soft)]">
            Informativo (AwesomeAPI), atualizado a cada 30 min{info.stale ? ' — usando a última resposta guardada' : ''}. Não altera seus lançamentos.
          </p>
        </>
      ) : (
        <p className="mt-2 text-xs text-[var(--text-muted)]">{busy ? 'Buscando cotação…' : 'Sem conexão agora. Tente de novo mais tarde.'}</p>
      )}
    </section>
  );
}
