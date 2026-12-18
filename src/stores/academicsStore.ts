import { create } from 'zustand';
import type { SubjectWithData, AttendanceRow } from '@/types';
import * as svc from '@/services/academics';
import type { SubjectInput, GradeInput } from '@/services/academics';

interface AcademicsState {
  subjects: SubjectWithData[];
  loading: boolean;
  load: () => Promise<void>;
  createSubject: (i: SubjectInput) => Promise<void>;
  updateSubject: (id: string, i: SubjectInput) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  addGrade: (subjectId: string, i: GradeInput) => Promise<void>;
  deleteGrade: (id: string) => Promise<void>;
  addAttendance: (subjectId: string, date: string, status: AttendanceRow['status']) => Promise<void>;
}

export const useAcademicsStore = create<AcademicsState>((set, get) => ({
  subjects: [],
  loading: false,
  load: async () => {
    set({ loading: true });
    try {
      const subjects = await svc.listSubjects();
      set({ subjects, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  createSubject: async (i) => { await svc.createSubject(i); await get().load(); },
  updateSubject: async (id, i) => { await svc.updateSubject(id, i); await get().load(); },
  deleteSubject: async (id) => { await svc.deleteSubject(id); set((s) => ({ subjects: s.subjects.filter((x) => x.id !== id) })); },
  addGrade: async (subjectId, i) => { await svc.addGrade(subjectId, i); await get().load(); },
  deleteGrade: async (id) => { await svc.deleteGrade(id); await get().load(); },
  addAttendance: async (subjectId, date, status) => { await svc.addAttendance(subjectId, date, status); await get().load(); },
}));
