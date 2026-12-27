import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  listFocusSessions: vi.fn(),
  saveFocusSession: vi.fn(),
  uiFeedback: vi.fn(),
}));

vi.mock('@/services/focus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/focus')>();
  return { ...actual, listFocusSessions: mocks.listFocusSessions, saveFocusSession: mocks.saveFocusSession };
});
vi.mock('@/services/sound', () => ({ uiFeedback: mocks.uiFeedback }));

import { FocusTimer } from './FocusTimer';

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 27, 10, 0, 0));
  mocks.listFocusSessions.mockResolvedValue([]);
  mocks.saveFocusSession.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('FocusTimer', () => {
  it('conta pelo relógio: 1 minuto rodando mostra 24:00 e pausar congela o tempo', async () => {
    render(<FocusTimer playlistId="p1" />);
    await advance(0);
    expect(screen.getByText('25:00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Começar/i }));
    // Avança 61 s de uma vez: o contador é derivado do prazo, não de 61 decrementos.
    await advance(61_000);
    expect(screen.getByText('23:59')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Pausar/i }));
    expect(screen.getByText('23:59')).toBeInTheDocument();
    await advance(10 * 60_000);
    expect(screen.getByText('23:59')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continuar/i })).toBeInTheDocument();
  });

  it('ao terminar sozinho grava a sessão com o total de minutos e a playlist', async () => {
    render(<FocusTimer playlistId="p1" />);
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: /Começar/i }));
    // 12 min rodando + 13 min (o restante) até zerar.
    await advance(12 * 60_000);
    expect(screen.getByText('13:00')).toBeInTheDocument();
    await advance(13 * 60_000);
    await flush();

    expect(mocks.saveFocusSession).toHaveBeenCalledTimes(1);
    expect(mocks.saveFocusSession).toHaveBeenCalledWith(expect.objectContaining({ minutes: 25, playlistId: 'p1' }));
    expect(screen.getByRole('status')).toHaveTextContent('Sessão de 25 min registrada.');
    // Depois de registrar, o timer volta ao total do preset.
    expect(screen.getByText('25:00')).toBeInTheDocument();
  });

  it('encerrar no meio do caminho grava só os minutos decorridos', async () => {
    render(<FocusTimer playlistId={null} />);
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: /Começar/i }));
    await advance(10 * 60_000 + 20_000);
    expect(screen.getByText('14:40')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Encerrar e salvar/i }));
    await flush();
    expect(mocks.saveFocusSession).toHaveBeenCalledWith(expect.objectContaining({ minutes: 10, playlistId: null }));
    expect(screen.getByRole('status')).toHaveTextContent('Sessão de 10 min registrada.');
  });

  it('não registra quando o serviço falha e mostra o motivo', async () => {
    mocks.saveFocusSession.mockRejectedValueOnce(new Error('Armazenamento cheio'));
    render(<FocusTimer />);
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: /Começar/i }));
    await advance(5 * 60_000);
    fireEvent.click(screen.getByRole('button', { name: /Encerrar e salvar/i }));
    await flush();
    expect(screen.getByRole('status')).toHaveTextContent('Armazenamento cheio');
  });

  it('não deixa trocar o preset com uma sessão pausada e libera depois de zerar', async () => {
    render(<FocusTimer />);
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: /Começar/i }));
    await advance(60_000);
    fireEvent.click(screen.getByRole('button', { name: /Pausar/i }));

    const preset50 = screen.getByRole('button', { name: '50 min' });
    expect(preset50).toBeDisabled();
    fireEvent.click(preset50);
    expect(screen.getByText('24:00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Zerar/i }));
    expect(screen.getByRole('button', { name: '50 min' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: '50 min' }));
    expect(screen.getByText('50:00')).toBeInTheDocument();
  });

  it('não deixa encerrar sem ter começado', async () => {
    render(<FocusTimer />);
    await advance(0);
    expect(screen.getByRole('button', { name: /Encerrar e salvar/i })).toBeDisabled();
    expect(mocks.saveFocusSession).not.toHaveBeenCalled();
  });
});
