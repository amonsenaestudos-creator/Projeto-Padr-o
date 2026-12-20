import { useEffect, useState } from 'react';
import { HardDrive, ShieldCheck } from 'lucide-react';
import { estimateStorage, requestPersistentStorage } from '@/database/webStore';
import { photoStats } from '@/services/photoStore';
import { formatBytes, storageLabel } from '@/utils/bytes';

interface State {
  usage: number;
  quota: number;
  pct: number | null;
  supported: boolean;
  photos: number;
  persisted: boolean;
}

/** Mostra quanto do armazenamento do navegador o app já usa e permite pedir persistência. */
export function StorageMeter() {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = async () => {
    const [estimate, photos] = await Promise.all([estimateStorage(), photoStats()]);
    let persisted = false;
    try { persisted = (await navigator.storage?.persisted?.()) ?? false; } catch { persisted = false; }
    setState({ ...estimate, photos: photos.count, persisted });
  };

  useEffect(() => { void load(); }, []);

  const askPersist = async () => {
    setBusy(true);
    try {
      const ok = await requestPersistentStorage();
      setNote(ok ? 'Pronto: o navegador não deve apagar seus dados sozinho.' : 'O navegador não concedeu a persistência agora. O backup continua sendo a garantia.');
      await load();
    } finally { setBusy(false); }
  };

  if (!state) {
    return <p className="mt-3 text-xs text-[var(--text-muted)]">Calculando espaço usado…</p>;
  }

  const pct = state.pct ?? 0;
  return (
    <div className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12.5px] font-medium">
          <HardDrive className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Espaço usado
        </p>
        <span className="text-[11.5px] text-[var(--text-muted)]">
          {state.supported ? storageLabel(state.usage, state.quota, state.pct) : formatBytes(state.usage)}
        </span>
      </div>
      {state.supported && state.quota > 0 && (
        <div className="progress mt-2 !h-1.5" role="img" aria-label={`${pct}% do armazenamento disponível em uso`}>
          <span style={{ width: `${Math.max(1, pct)}%` }} />
        </div>
      )}
      <p className="mt-2 text-[11px] leading-4 text-[var(--text-muted)]">
        {state.photos > 0 ? `${state.photos} foto(s) no aparelho. ` : ''}
        Fotos e anexos não entram no backup JSON — vale exportar o backup de vez em quando.
      </p>
      <button
        type="button"
        onClick={() => void askPersist()}
        disabled={busy || state.persisted}
        className="btn-secondary mt-2 !min-h-8 px-3 text-xs"
      >
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {state.persisted ? 'Dados fixados neste aparelho' : busy ? 'Pedindo…' : 'Pedir para não apagar os dados'}
      </button>
      {note && <p className="mt-2 text-[11px] text-[var(--text-muted)]" role="status">{note}</p>}
    </div>
  );
}
