import { create } from 'zustand';
import type { ProjectWithDetails } from '@/types';
import * as projectService from '@/services/projects';
import type { ProjectInput } from '@/services/projects';

interface ProjectState {
  projects: ProjectWithDetails[];
  loading: boolean;
  load: () => Promise<void>;
  create: (input: ProjectInput) => Promise<string>;
  update: (id: string, input: ProjectInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  addStep: (projectId: string, title: string) => Promise<void>;
  toggleStep: (stepId: string) => Promise<void>;
  deleteStep: (stepId: string) => Promise<void>;
  addNote: (projectId: string, content: string) => Promise<void>;
  deleteNote: (noteId: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const projects = await projectService.listProjects();
      set({ projects, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  create: async (input) => {
    const id = await projectService.createProject(input);
    await get().load();
    return id;
  },
  update: async (id, input) => {
    await projectService.updateProject(id, input);
    await get().load();
  },
  remove: async (id) => {
    await projectService.deleteProject(id);
    await get().load();
  },
  addStep: async (projectId, title) => {
    await projectService.addProjectStep(projectId, title);
    await get().load();
  },
  toggleStep: async (stepId) => {
    await projectService.toggleProjectStep(stepId);
    await get().load();
  },
  deleteStep: async (stepId) => {
    await projectService.deleteProjectStep(stepId);
    await get().load();
  },
  addNote: async (projectId, content) => {
    await projectService.addProjectNote(projectId, content);
    await get().load();
  },
  deleteNote: async (noteId) => {
    await projectService.deleteProjectNote(noteId);
    await get().load();
  },
}));
