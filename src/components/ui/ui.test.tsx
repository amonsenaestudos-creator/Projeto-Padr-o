import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PageHeader } from './PageHeader';
import { EmptyState } from './EmptyState';
import { StatusMessage } from './StatusMessage';
import { Segmented } from './Segmented';
import { Modal } from './Modal';
import { Field } from './Field';
import { Skeleton } from './Skeleton';

describe('PageHeader', () => {
  it('mantém hierarquia de título única e ações alinhadas', () => {
    render(
      <PageHeader
        eyebrow="Rotina"
        title="Tarefas"
        description="Planeje o que importa."
        actions={<button type="button">Nova</button>}
        meta={<span>Hoje</span>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Tarefas' })).toBeInTheDocument();
    expect(screen.getByText('Rotina')).toBeInTheDocument();
    expect(screen.getByText('Planeje o que importa.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova' })).toBeInTheDocument();
    expect(screen.getByText('Hoje')).toBeInTheDocument();
  });
});

describe('EmptyState', () => {
  it('mostra uma única ação principal', () => {
    render(
      <EmptyState
        title="Nenhuma tarefa ainda"
        description="Comece por uma coisa só."
        action={<button type="button">Criar tarefa</button>}
      />,
    );
    expect(screen.getByText('Nenhuma tarefa ainda')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

describe('StatusMessage', () => {
  it('anuncia mudanças em região live sem roubar foco', () => {
    render(<StatusMessage message="Tarefa salva." tone="ok" />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Tarefa salva.')).toBeInTheDocument();
  });

  it('mantém a região live vazia quando não há mensagem', () => {
    render(<StatusMessage message={null} />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
  });
});

describe('Segmented', () => {
  it('expõe o estado ativo por aria-pressed e troca ao clicar', () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Visualização"
        value="day"
        onChange={onChange}
        options={[{ value: 'day', label: 'Dia' }, { value: 'week', label: 'Semana' }]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Dia' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Semana' }));
    expect(onChange).toHaveBeenCalledWith('week');
  });
});

describe('Modal', () => {
  it('abre como diálogo acessível e fecha com ESC', async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Nova rotina">
        <p>Conteúdo</p>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Nova rotina' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('não fecha no ESC quando o fechamento está bloqueado', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Salvando" dismissible={false}>
        <p>Conteúdo</p>
      </Modal>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Field', () => {
  it('liga rótulo, erro e controle pelo id', () => {
    render(
      <Field label="Título" htmlFor="title" error="Informe um título.">
        <input className="input" />
      </Field>,
    );
    const input = screen.getByLabelText('Título');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'title-error');
    expect(screen.getByText('Informe um título.')).toHaveAttribute('id', 'title-error');
  });
});

describe('Skeleton', () => {
  it('fica escondido de leitores de tela', () => {
    const { container } = render(<Skeleton width="60%" />);
    expect(container.querySelector('.ui-skeleton')).toHaveAttribute('aria-hidden', 'true');
  });
});
