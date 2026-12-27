import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ActiveWorkoutSession, WorkoutSessionSet } from '@/types';

const mocks = vi.hoisted(() => ({
  getActiveSession: vi.fn(),
  logSet: vi.fn(),
  removeSessionSet: vi.fn(),
  clearRestTimer: vi.fn(),
  finishSession: vi.fn(),
  discardSession: vi.fn(),
  listExerciseLogs: vi.fn(),
  uiFeedback: vi.fn(),
  refreshWorkouts: vi.fn(),
}));

vi.mock('@/services/workoutSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/workoutSession')>();
  return {
    ...actual,
    getActiveSession: mocks.getActiveSession,
    logSet: mocks.logSet,
    removeSessionSet: mocks.removeSessionSet,
    clearRestTimer: mocks.clearRestTimer,
    finishSession: mocks.finishSession,
    discardSession: mocks.discardSession,
  };
});

vi.mock('@/services/exerciseLogs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/exerciseLogs')>();
  return { ...actual, listExerciseLogs: mocks.listExerciseLogs };
});

vi.mock('@/services/sound', () => ({ uiFeedback: mocks.uiFeedback }));
vi.mock('@/services/music', () => ({ listWorkoutPlaylists: vi.fn(async () => []) }));

vi.mock('@/stores/workoutStore', () => ({
  useWorkoutStore: { getState: () => ({ load: mocks.refreshWorkouts }) },
}));

import { WorkoutSessionPage } from './WorkoutSessionPage';

const workout = {
  id: 'w1', name: 'Força A', weekday: null, notes: '', active: true, createdAt: '', updatedAt: '',
  exercises: [{
    id: 'e1', workoutId: 'w1', name: 'Supino', muscleGroup: 'Peito', setsCount: 3, reps: '8-12',
    weight: '20 kg', restSeconds: 60, notes: '', sortOrder: 0, createdAt: '', updatedAt: '',
  }],
};

function makeSet(partial: Partial<WorkoutSessionSet> = {}): WorkoutSessionSet {
  return {
    id: 'set1', sessionId: 's1', exerciseId: 'e1', exerciseName: 'Supino', setIndex: 1,
    weight: 20, reps: 10, rir: null, isWarmup: false, note: '',
    completedAt: new Date().toISOString(), createdAt: '', updatedAt: '', ...partial,
  };
}

function makeSession(partial: Partial<ActiveWorkoutSession> = {}): ActiveWorkoutSession {
  return {
    id: 's1', workoutId: 'w1', startedAt: new Date(Date.now() - 90_000).toISOString(), status: 'active',
    endedAt: null, durationSeconds: null, restEndsAt: null, restNextLabel: '', workoutLogId: null,
    createdAt: '', updatedAt: '', sets: [], workout: workout as ActiveWorkoutSession['workout'], ...partial,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/treino']}>
      <WorkoutSessionPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getActiveSession.mockResolvedValue(null);
  mocks.listExerciseLogs.mockResolvedValue([]);
  mocks.logSet.mockResolvedValue(undefined);
  mocks.clearRestTimer.mockResolvedValue(undefined);
  mocks.removeSessionSet.mockResolvedValue(undefined);
  mocks.discardSession.mockResolvedValue(undefined);
  mocks.refreshWorkouts.mockResolvedValue(undefined);
  mocks.finishSession.mockResolvedValue({
    workoutLogId: 'log1', durationSeconds: 125, durationMinutes: 2,
    summary: { totalSets: 1, workingSets: 1, warmupSets: 0, exercises: 1, volumeKg: 200 },
  });
});

describe('WorkoutSessionPage — estados', () => {
  it('sem sessão ativa, explica como iniciar e leva aos treinos', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: /Nenhum treino em andamento/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ir para Treinos/i })).toHaveAttribute('href', '/treinos');
  });

  it('mostra erro de carregamento sem fingir sessão', async () => {
    mocks.getActiveSession.mockRejectedValue(new Error('Banco indisponível'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Banco indisponível');
  });
});

describe('WorkoutSessionPage — registro de séries', () => {
  it('sugere carga e repetições da ficha e registra a série', async () => {
    mocks.getActiveSession.mockResolvedValue(makeSession());
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Força A' })).toBeInTheDocument();
    expect(screen.getByLabelText('Carga (kg)')).toHaveValue('20');
    expect(screen.getByLabelText(/Repetições/)).toHaveValue('8');
    expect(screen.getByRole('button', { name: /Registrar série 1/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Registrar série 1/i }));

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledTimes(1));
    expect(mocks.logSet).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 's1', exerciseId: 'e1', exerciseName: 'Supino', weight: 20, reps: 8, rir: null, isWarmup: false,
    }));
    expect(mocks.refreshWorkouts).not.toHaveBeenCalled();
  });

  it('recusa repetições inválidas sem chamar o serviço', async () => {
    mocks.getActiveSession.mockResolvedValue(makeSession());
    renderPage();
    const reps = await screen.findByLabelText(/Repetições/);
    fireEvent.change(reps, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar série 1/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Informe repetições/i);
    expect(mocks.logSet).not.toHaveBeenCalled();
  });

  it('lista séries registradas e permite remover (desfazer)', async () => {
    mocks.getActiveSession.mockResolvedValue(makeSession({ sets: [makeSet({ setIndex: 1 }), makeSet({ id: 'set2', setIndex: 2, weight: 22.5, reps: 8, rir: 2 })] }));
    renderPage();
    expect(await screen.findByRole('button', { name: /Registrar série 3/i })).toBeInTheDocument();
    expect(screen.getByText(/22,5 kg · 8 reps · RIR 2/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remover série 2' }));
    await waitFor(() => expect(mocks.removeSessionSet).toHaveBeenCalledWith('set2'));
  });
});

describe('WorkoutSessionPage — descanso e finalização', () => {
  it('mostra o descanso a partir do timestamp salvo e permite pular', async () => {
    mocks.getActiveSession.mockResolvedValue(makeSession({
      restEndsAt: new Date(Date.now() + 45_000).toISOString(), restNextLabel: 'Supino', sets: [makeSet()],
    }));
    renderPage();
    const banner = await screen.findByLabelText('Descanso em andamento');
    expect(banner).toHaveTextContent('Próxima: Supino');
    fireEvent.click(screen.getByRole('button', { name: /Pular descanso/i }));
    await waitFor(() => expect(mocks.clearRestTimer).toHaveBeenCalledWith('s1'));
  });

  it('só habilita finalizar com ao menos uma série e salva as notas', async () => {
    mocks.getActiveSession.mockResolvedValue(makeSession({ sets: [makeSet()] }));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Finalizar treino/i }));
    fireEvent.change(screen.getByLabelText(/Notas do treino/i), { target: { value: 'Bom treino' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar e salvar/i }));

    await waitFor(() => expect(mocks.finishSession).toHaveBeenCalledWith('s1', 'Bom treino'));
    expect(await screen.findByRole('heading', { name: 'Treino concluído' })).toBeInTheDocument();
    expect(mocks.refreshWorkouts).toHaveBeenCalled();
    expect(screen.getByText(/volume 200 kg/)).toBeInTheDocument();
  });

  it('mantém finalizar desabilitado sem séries registradas', async () => {
    mocks.getActiveSession.mockResolvedValue(makeSession());
    renderPage();
    expect(await screen.findByRole('button', { name: /Finalizar treino/i })).toBeDisabled();
    expect(screen.getByText(/Registre ao menos uma série para finalizar/i)).toBeInTheDocument();
  });

  it('descarta a sessão somente após confirmação', async () => {
    mocks.getActiveSession.mockResolvedValueOnce(makeSession({ sets: [makeSet()] })).mockResolvedValue(null);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar treino' }));
    expect(mocks.discardSession).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sim, descartar' }));
    await waitFor(() => expect(mocks.discardSession).toHaveBeenCalledWith('s1'));
    expect(await screen.findByRole('heading', { name: /Nenhum treino em andamento/i })).toBeInTheDocument();
  });
});
