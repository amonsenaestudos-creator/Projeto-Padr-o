import { create } from 'zustand';
import type { Note } from '@/types';
import * as svc from '@/services/notes';
import type { NoteInput } from '@/services/notes';

interface NoteState {
  notes: Note[]; loading: boolean;
  load: () => Promise<void>;
  create: (i: NoteInput) => Promise<void>;
  update: (id: string, i: NoteInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  togglePinned: (id: string) => Promise<void>;
}

export const useNoteStore = create<NoteState>((set, get) => ({
  notes: [], loading: false,
  load: async () => { set({ loading: true }); try { set({ notes: await svc.listNotes(), loading: false }); } catch { set({ loading: false }); } },
  create: async (i) => { await svc.createNote(i); await get().load(); },
  update: async (id, i) => { await svc.updateNote(id, i); await get().load(); },
  remove: async (id) => { await svc.deleteNote(id); set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })); },
  togglePinned: async (id) => { await svc.togglePinned(id); await get().load(); },
}));
