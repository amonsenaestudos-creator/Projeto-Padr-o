import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('não executa nada até confirmar e permite cancelar', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        tone="danger"
        title="Excluir esta tarefa?"
        description="Ela vai para a lixeira recente."
        confirmLabel="Excluir tarefa"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Excluir esta tarefa?')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirma pelo botão de ação', () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog open title="Restaurar?" confirmLabel="Restaurar backup" onConfirm={onConfirm} onCancel={() => undefined} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Restaurar backup/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('bloqueia botões e fechamento enquanto está ocupado', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open busy title="Excluindo…" confirmLabel="Excluir" onConfirm={() => undefined} onCancel={onCancel} />,
    );
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Aguarde/ })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });
});
