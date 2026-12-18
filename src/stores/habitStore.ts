import { create } from 'zustand';
import type { HabitWithLogs } from '@/types';
import * as svc from '@/services/habits';
import type { HabitInput } from '@/services/habits';

interface HabitState {
  habits: HabitWithLogs[];
  loading: boolean;
  load: () => Promise<void>;
  create: (i: HabitInput) => Promise<void>;
  update: (id: string, i: HabitInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  toggleDay: (habitId: string, date: string) => Promise<void>;
}

export const useHabitStore = create<HabitState>((set, get) => ({
  habits: [], loading: false,
  load: async () => { set({ loading: true }); try { set({ habits: await svc.listHabits(), loading: false }); } catch { set({ loading: false }); } },
  create: async (i) => { await svc.createHabit(i); await get().load(); },
  update: async (id, i) => { await svc.updateHabit(id, i); await get().load(); },
  remove: async (id) => { await svc.deleteHabit(id); set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })); },
  toggleDay: async (habitId, date) => { await svc.toggleHabitDay(habitId, date); await get().load(); },
}));
