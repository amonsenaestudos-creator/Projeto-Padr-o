import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/utils/date';

export type StatusTone = 'info' | 'ok' | 'error' | 'warn';

interface Props {
  message?: string | null;
  tone?: StatusTone;
  className?: string;
  /** Mantém o espaço reservado mesmo sem mensagem (evita salto de layout). */
  reserve?: boolean;
}

const ICONS = { ok: CheckCircle2, error: AlertCircle, warn: AlertCircle, info: Info } as const;

/**
 * Mensagem de estado acessível: leitores de tela anunciam mudanças de
 * salvamento sem roubar o foco do usuário.
 */
export function StatusMessage({ message, tone = 'info', className, reserve }: Props) {
  const Icon = ICONS[tone];
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn('min-h-0', className)}
    >
      {message ? (
        <p className="ui-status" data-tone={tone}>
          <Icon size={15} className="mt-px shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </p>
      ) : reserve ? (
        <p className="min-h-[34px]" />
      ) : null}
    </div>
  );
}
