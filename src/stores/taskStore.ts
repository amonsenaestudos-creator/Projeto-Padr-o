import { create } from 'zustand';
import type { TaskWithSubtasks } from '@/types';
import * as taskService from '@/services/tasks';
import type { TaskInput } from '@/services/tasks';

interface TaskState {
  tasks: TaskWithSubtasks[];
  loading: boolean;
  initialized: boolean;
  error: string | null;
  filter: 'all' | 'today' | 'pending' | 'completed' | 'overdue';
  search: string;
  load: () => Promise<void>;
  create: (input: TaskInput) => Promise<void>;
  update: (id: string, input: TaskInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  restoreDeleted: (deletionId: string) => Promise<void>;
  toggle: (id: string) => Promise<void>;
  postpone: (id: string, days?: number) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<void>;
  toggleSubtask: (id: string, taskId: string) => Promise<void>;
  deleteSubtask: (id: string, taskId: string) => Promise<void>;
  setFilter: (filter: TaskState['filter']) => void;
  setSearch: (search: string) => void;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  loading: false,
  initialized: false,
  error: null,
  filter: 'all',
  search: '',

  load: async () => {
    set({ loading: true, error: null });
    try {
      const tasks = await taskService.listTasks();
      set({ tasks, loading: false, initialized: true });
    } catch (err) {
      set({ loading: false, error: err instanceof Error ? err.message : 'Erro ao carregar tarefas.', initialized: true });
    }
  },

  create: async (input) => {
    await taskService.createTask(input);
    await get().load();
  },

  update: async (id, input) => {
    await taskService.updateTask(id, input);
    await get().load();
  },

  remove: async (id) => {
    await taskService.deleteTask(id);
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
  },

  restoreDeleted: async (deletionId) => {
    await taskService.restoreDeletedTask(deletionId);
    await get().load();
  },

  toggle: async (id) => {
    await taskService.toggleTaskCompleted(id);
    await get().load();
  },

  postpone: async (id, days = 1) => {
    await taskService.postponeTask(id, days);
    await get().load();
  },

  addSubtask: async (taskId, title) => {
    await taskService.addSubtask(taskId, title);
    await get().load();
  },

  toggleSubtask: async (id, _taskId) => {
    await taskService.toggleSubtask(id);
    await get().load();
  },

  deleteSubtask: async (id, _taskId) => {
    await taskService.deleteSubtask(id);
    await get().load();
  },

  setFilter: (filter) => set({ filter }),
  setSearch: (search) => set({ search }),
}));
