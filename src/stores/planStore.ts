import { create } from 'zustand';
import type { PlanBlock, PlanBlockInput } from '@/services/plan';
import * as svc from '@/services/plan';

interface PlanState {
  date: string;
  blocks: PlanBlock[];
  loading: boolean;
  load: (date: string) => Promise<void>;
  save: (date: string, blocks: PlanBlockInput[]) => Promise<void>;
  toggle: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  clear: (date: string) => Promise<void>;
}

export const usePlanStore = create<PlanState>((set, get) => ({
  date: '',
  blocks: [],
  loading: false,
  load: async (date) => {
    set({ loading: true, date });
    try {
      const blocks = await svc.listPlanBlocks(date);
      set({ blocks, loading: false });
    } catch {
      set({ blocks: [], loading: false });
    }
  },
  save: async (date, blocks) => {
    await svc.replacePlan(date, blocks);
    await get().load(date);
  },
  toggle: async (id) => {
    await svc.togglePlanBlock(id);
    set((s) => ({ blocks: s.blocks.map((b) => (b.id === id ? { ...b, done: !b.done } : b)) }));
  },
  remove: async (id) => {
    await svc.deletePlanBlock(id);
    set((s) => ({ blocks: s.blocks.filter((b) => b.id !== id) }));
  },
  clear: async (date) => {
    await svc.clearPlan(date);
    set({ blocks: [] });
  },
}));
