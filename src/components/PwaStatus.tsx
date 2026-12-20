import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useServiceWorker } from '@/hooks/useServiceWorker';
import { cn } from '@/utils/date';

/**
 * Indicador honesto de conexão: não existe sincronização na nuvem, então o
 * texto fala de armazenamento local e, quando cai a rede, avisa sem drama.
 */
export function ConnectionBadge({ className }: { className?: string }) {
  const online = useOnlineStatus();
  return (
    <span
      className={cn(
        'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elev)] px-2 sm:px-3 py-1.5 text-[11.5px] font-medium',
        online ? 'text-[var(--text-muted)]' : 'text-[var(--warn)]',
        className,
      )}
      title={online ? 'Tudo é salvo neste aparelho. Não há envio para servidores.' : 'Sem internet agora. Você pode continuar: tudo é salvo no aparelho.'}
      role="status"
      aria-live="polite"
    >
      {online ? (
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--ok)]" aria-hidden="true" />
      ) : (
        <WifiOff className="h-3 w-3" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{online ? 'Salvo neste aparelho' : 'Sem conexão · salvo aqui'}</span>
      <span className="sm:hidden" aria-hidden="true">{online ? 'Local' : 'Offline'}</span>
    </span>
  );
}

/** Aviso de novo build instalado pelo Service Worker. */
export function UpdateBanner() {
  const { updateAvailable, applyUpdate } = useServiceWorker();
  if (!updateAvailable) return null;
  return (
    <div
      className="fixed inset-x-3 bottom-[calc(96px+env(safe-area-inset-bottom))] z-[80] mx-auto flex max-w-md items-center gap-3 rounded-[16px] border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--bg-elev)] px-4 py-3 shadow-[var(--shadow-lg)] md:bottom-6 md:right-6 md:left-auto md:mx-0"
      role="status"
      aria-live="polite"
    >
      <RefreshCw className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-[12.5px] leading-5">
        <span className="font-semibold">Nova versão disponível.</span> Atualize para ver as últimas melhorias.
      </p>
      <button type="button" className="btn-primary !min-h-8 shrink-0 px-3 text-xs" onClick={applyUpdate}>
        Atualizar
      </button>
    </div>
  );
}
