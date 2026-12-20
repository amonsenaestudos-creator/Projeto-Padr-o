import { AlertTriangle, Loader2 } from 'lucide-react';
import { Modal } from './Modal';
import { cn } from '@/utils/date';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Diálogo único de confirmação para ações destrutivas ou com perda de dados.
 * Substitui o `confirm()` nativo: mesma linguagem visual do app, foco preso,
 * fecha com ESC/clique fora (quando não está salvando) e devolve o foco.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const danger = tone === 'danger';
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title={title}
      description={description}
      dismissible={!busy}
      footer={(
        <>
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={cn(danger ? 'btn-danger' : 'btn-primary')}
            onClick={() => void onConfirm()}
            disabled={busy}
          >
            {busy
              ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              : danger && <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Aguarde…' : confirmLabel}
          </button>
        </>
      )}
    >
      {danger && (
        <p className="rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_26%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2.5 text-[12.5px] leading-5 text-[var(--text-muted)]">
          Confira com calma antes de continuar. A ação só acontece depois que você confirmar.
        </p>
      )}
    </Modal>
  );
}
