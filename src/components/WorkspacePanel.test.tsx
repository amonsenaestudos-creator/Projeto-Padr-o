import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useHabitStore } from '@/stores/habitStore';

const mocks = vi.hoisted(() => ({ addInbox: vi.fn() }));
vi.mock('@/services/inbox', () => ({ addInbox: mocks.addInbox }));

import { WorkspacePanel } from './WorkspacePanel';

const TODAY = '2026-12-27';

function renderPanel(onClose = vi.fn()) {
  const view = render(
    <MemoryRouter initialEntries={['/']}>
      <WorkspacePanel onClose={onClose} />
    </MemoryRouter>,
  );
  return { ...view, onClose };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.addInbox.mockResolvedValue({ id: 'i1' });
  // Fixa "hoje" para o pulso do dia ficar determinístico.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
  useTaskStore.setState({
    tasks: [
      { id: 't1', title: 'Hoje', status: 'pending', dueDate: TODAY, subtasks: [] },
      { id: 't2', title: 'Atrasada', status: 'pending', dueDate: '2026-12-20', subtasks: [] },
      { id: 't3', title: 'Feita', status: 'completed', dueDate: TODAY, subtasks: [] },
    ] as never,
    load: vi.fn().mockResolvedValue(undefined) as never,
  });
  useEventStore.setState({
    events: [
      { id: 'e1', startDate: TODAY },
      { id: 'e2', startDate: '2026-12-30' },
      { id: 'e3', startDate: '2027-02-01' },
    ] as never,
    loadRange: vi.fn().mockResolvedValue(undefined) as never,
  });
  useHabitStore.setState({
    habits: [
      { id: 'h1', active: true, frequency: 'daily', weekdays: null, logs: [{ date: TODAY, completed: true }] },
      { id: 'h2', active: true, frequency: 'daily', weekdays: null, logs: [] },
    ] as never,
    load: vi.fn().mockResolvedValue(undefined) as never,
  });
});

describe('WorkspacePanel', () => {
  it('mostra o pulso do dia com dados reais das lojas', async () => {
    renderPanel();
    expect(screen.getByRole('complementary', { name: 'Painel de trabalho' })).toBeInTheDocument();
    // Enquanto as lojas carregam, os números não são inventados.
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Carregando...')).not.toBeInTheDocument());

    const tasksTile = screen.getByTitle('Abrir Tarefas hoje');
    expect(tasksTile).toHaveAttribute('href', '/tarefas');
    expect(tasksTile).toHaveTextContent('1');
    expect(screen.getByTitle('Abrir Atrasadas')).toHaveTextContent('1');
    expect(screen.getByTitle('Abrir Compromissos hoje')).toHaveTextContent('1');
    expect(screen.getByTitle('Abrir Próximos 7 dias')).toHaveTextContent('1');
    expect(screen.getByTitle('Abrir Hábitos hoje')).toHaveTextContent('1/2');
  });

  it('guarda a captura rápida de verdade na caixa de entrada', async () => {
    renderPanel();
    const field = screen.getByLabelText(/Texto para guardar na caixa de entrada/i);
    fireEvent.change(field, { target: { value: '  Ideia nova  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar na caixa/i }));

    await waitFor(() => expect(mocks.addInbox).toHaveBeenCalledWith('Ideia nova', 'idea'));
    expect(await screen.findByRole('status')).toHaveTextContent('Guardado na caixa de entrada');
    expect(screen.getByRole('link', { name: /Abrir caixa de entrada/i })).toHaveAttribute('href', '/caixa');
    expect(field).toHaveValue('');
  });

  it('não chama o serviço com texto vazio e mostra o motivo', async () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText(/Texto para guardar/i), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar na caixa/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Escreva algo para guardar/i);
    expect(mocks.addInbox).not.toHaveBeenCalled();
  });

  it('mostra o erro do serviço sem fingir que guardou', async () => {
    mocks.addInbox.mockRejectedValueOnce(new Error('Armazenamento cheio'));
    renderPanel();
    fireEvent.change(screen.getByLabelText(/Texto para guardar/i), { target: { value: 'Teste' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar na caixa/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Armazenamento cheio');
    expect(screen.queryByText(/Guardado na caixa de entrada/i)).not.toBeInTheDocument();
  });

  it('dispara as ações existentes e fecha o painel pelo botão', () => {
    localStorage.setItem('central-rotina:recent', JSON.stringify(['/tarefas', '/agenda']));
    const { onClose } = renderPanel();
    const listener = vi.fn();
    window.addEventListener('assistant:open', listener);
    window.addEventListener('search:open', listener);
    window.addEventListener('quick-add:open', listener);

    fireEvent.click(screen.getByRole('button', { name: /Perguntar ao ORBE/i }));
    fireEvent.click(screen.getByRole('button', { name: /Busca global/i }));
    fireEvent.click(screen.getByRole('button', { name: /Captura rápida/i }));
    expect(listener).toHaveBeenCalledTimes(3);

    // Recentes vêm do localStorage e ignoram a página atual ("/").
    expect(screen.getByRole('link', { name: 'Tarefas' })).toHaveAttribute('href', '/tarefas');
    expect(screen.getByRole('link', { name: 'Agenda' })).toHaveAttribute('href', '/agenda');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar painel de trabalho' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    window.removeEventListener('assistant:open', listener);
    window.removeEventListener('search:open', listener);
    window.removeEventListener('quick-add:open', listener);
  });
});
