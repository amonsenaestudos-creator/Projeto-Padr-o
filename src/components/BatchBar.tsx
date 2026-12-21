import type { ReactNode } from 'react';
import { Loader2, Undo2, X } from 'lucide-react';
import { cn } from '@/utils/date';
import '@/styles/batch.css';

export interface BatchBarProps {
  count: number;
  total: number;
  noun: [string, string];
  onSelectAll: () => void;
  onClear: () => void;
  onExit: () => void;
  busy?: boolean;
  note?: { tone: 'ok' | 'danger' | 'info'; text: string; undo?: () => Promise<void> } | null;
  onUndo?: () => void;
  onDismissNote?: () => void;
  children: ReactNode;
}

/**
 * Barra contextual de operações em lote. Fica fixa na parte de baixo (acima da
 * navegação móvel) enquanto houver seleção ativa e mostra a contagem real.
 */
export function BatchBar({ count, total, noun, onSelectAll, onClear, onExit, busy, note, onUndo, onDismissNote, children }: BatchBarProps) {
  const label = (n: number) => (n === 1 ? noun[0] : noun[1]);
  return (
    <div className="batch-wrap" role="region" aria-label="Ações em lote">
      {note && (
        <div
          className={cn(
            'batch-note',
            note.tone === 'ok' && 'batch-note-ok',
            note.tone === 'danger' && 'batch-note-danger',
          )}
          role={note.tone === 'danger' ? 'alert' : 'status'}
        >
          <span className="min-w-0 flex-1">{note.text}</span>
          {note.undo && onUndo && (
            <button type="button" className="btn-secondary !min-h-8 !px-2.5 !text-xs" onClick={onUndo} disabled={busy}>
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Desfazer
            </button>
          )}
          <button type="button" className="icon-btn !h-8 !w-8" aria-label="Fechar aviso" onClick={() => (onDismissNote ? onDismissNote() : onClear())}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="batch-bar">
        <div className="flex min-w-0 items-center gap-2">
          <span className="batch-count" aria-live="polite">
            {count} {label(count)} {count === 1 ? 'selecionada' : 'selecionadas'}
          </span>
          {total > 0 && count < total && (
            <button type="button" className="batch-link" onClick={onSelectAll} disabled={busy}>
              Selecionar {total === 1 ? 'a única' : `todas (${total})`}
            </button>
          )}
          {count > 0 && (
            <button type="button" className="batch-link" onClick={onClear} disabled={busy}>Limpar</button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {children}
          <button type="button" className="btn-ghost !min-h-9 !px-2.5 !text-xs" onClick={onExit} disabled={busy}>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />} Sair
          </button>
        </div>
      </div>
    </div>
  );
}
