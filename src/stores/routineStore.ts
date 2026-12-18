import { create } from 'zustand';
import type { RoutineLog, RoutineLogStatus, RoutineWithActivities } from '@/types';
import * as svc from '@/services/routines';
import type { RoutineInput } from '@/services/routines';
import { todayISO } from '@/utils/date';

interface RoutineState {
  routines: RoutineWithActivities[];
  logs: RoutineLog[];
  date: string;
  loading: boolean;
  error: string | null;
  load: (date?: string) => Promise<void>;
  create: (input: RoutineInput) => Promise<void>;
  update: (id: string, input: RoutineInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setActive: (id: string, active: boolean) => Promise<void>;
  setLog: (activity: { id: string; routineId: string }, date: string, status: RoutineLogStatus, movedToTime?: string | null) => Promise<void>;
  clearLog: (activityId: string, date: string) => Promise<void>;
}

export const useRoutineStore = create<RoutineState>((set, get) => ({
  routines: [], logs: [], date: todayISO(), loading: false, error: null,
  load: async (date) => {
    const d = date ?? get().date ?? todayISO();
    set({ loading: true, error: null, date: d });
    try {
      const [routines, logs] = await Promise.all([svc.listRoutines(), svc.listRoutineLogsForDate(d)]);
      set({ routines, logs, loading: false });
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Erro ao carregar rotinas.' });
    }
  },
  create: async (input) => {
    await svc.createRoutine(input);
    await get().load(get().date);
  },
  update: async (id, input) => {
    await svc.updateRoutine(id, input);
    await get().load(get().date);
  },
  remove: async (id) => {
    await svc.deleteRoutine(id);
    await get().load(get().date);
  },
  setActive: async (id, active) => {
    await svc.setRoutineActive(id, active);
    await get().load(get().date);
  },
  setLog: async (activity, date, status, movedToTime = null) => {
    await svc.setRoutineLog(activity, date, status, movedToTime);
    const logs = await svc.listRoutineLogsForDate(date);
    set({ logs });
  },
  clearLog: async (activityId, date) => {
    await svc.clearRoutineLog(activityId, date);
    const logs = await svc.listRoutineLogsForDate(date);
    set({ logs });
  },
}));
