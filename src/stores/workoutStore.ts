import { create } from 'zustand';
import type { WorkoutWithExercises, WorkoutLog } from '@/types';
import * as svc from '@/services/workouts';
import type { WorkoutInput, ExerciseInput, WorkoutLogInput } from '@/services/workouts';

interface WorkoutState {
  workouts: WorkoutWithExercises[]; logs: WorkoutLog[]; loading: boolean;
  load: () => Promise<void>;
  createWorkout: (i: WorkoutInput) => Promise<void>;
  updateWorkout: (id: string, i: WorkoutInput) => Promise<void>;
  removeWorkout: (id: string) => Promise<void>;
  addExercise: (workoutId: string, i: ExerciseInput) => Promise<void>;
  updateExercise: (id: string, i: ExerciseInput) => Promise<void>;
  removeExercise: (id: string) => Promise<void>;
  addLog: (i: WorkoutLogInput) => Promise<void>;
  removeLog: (id: string) => Promise<void>;
}

export const useWorkoutStore = create<WorkoutState>((set, get) => ({
  workouts: [], logs: [], loading: false,
  load: async () => {
    set({ loading: true });
    try { const [workouts, logs] = await Promise.all([svc.listWorkouts(), svc.listWorkoutLogs()]); set({ workouts, logs, loading: false }); }
    catch { set({ loading: false }); }
  },
  createWorkout: async (i) => { await svc.createWorkout(i); await get().load(); },
  updateWorkout: async (id, i) => { await svc.updateWorkout(id, i); await get().load(); },
  removeWorkout: async (id) => { await svc.deleteWorkout(id); await get().load(); },
  addExercise: async (workoutId, i) => { await svc.addExercise(workoutId, i); await get().load(); },
  updateExercise: async (id, i) => { await svc.updateExercise(id, i); await get().load(); },
  removeExercise: async (id) => { await svc.deleteExercise(id); await get().load(); },
  addLog: async (i) => { await svc.createWorkoutLog(i); await get().load(); },
  removeLog: async (id) => { await svc.deleteWorkoutLog(id); await get().load(); },
}));
