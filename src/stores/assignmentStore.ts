import { create } from 'zustand';
import type { AssignmentWithSteps } from '@/types';
import * as svc from '@/services/assignments';
import type { AssignmentInput } from '@/services/assignments';

interface AssignmentState {
  assignments: AssignmentWithSteps[];
  loading: boolean;
  load: () => Promise<void>;
  create: (input: AssignmentInput) => Promise<void>;
  update: (id: string, input: AssignmentInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  addStep: (id: string, title: string) => Promise<void>;
  toggleStep: (stepId: string) => Promise<void>;
  deleteStep: (stepId: string) => Promise<void>;
}

export const useAssignmentStore = create<AssignmentState>((set, get) => ({
  assignments: [],
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const assignments = await svc.listAssignments();
      set({ assignments, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  create: async (input) => { await svc.createAssignment(input); await get().load(); },
  update: async (id, input) => { await svc.updateAssignment(id, input); await get().load(); },
  remove: async (id) => { await svc.deleteAssignment(id); set((s) => ({ assignments: s.assignments.filter((a) => a.id !== id) })); },
  addStep: async (id, title) => { await svc.addStep(id, title); await get().load(); },
  toggleStep: async (stepId) => { await svc.toggleStep(stepId); await get().load(); },
  deleteStep: async (stepId) => { await svc.deleteStep(stepId); await get().load(); },
}));
