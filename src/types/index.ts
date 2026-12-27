export type ID = string;

export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'postponed' | 'cancelled';
export type TaskCategory = 'school' | 'study' | 'home' | 'personal' | 'workout' | 'other';
export type RepeatRule = 'none' | 'daily' | 'weekly' | 'monthly' | 'weekdays' | 'custom';

export interface Task {
  id: ID;
  title: string;
  description: string;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  priority: Priority;
  category: TaskCategory;
  status: TaskStatus;
  repeatRule: RepeatRule;
  repeatDays: string | null; // JSON array of weekdays 0-6
  reminderMinutes: number | null;
  estimatedMinutes: number | null;
  /** Projeto ao qual a tarefa pertence (opcional). */
  projectId: string | null;
  /** Horário preferido para fazer a tarefa (HH:mm), usado pelo planejador. */
  preferredTime: string | null;
  /** Dias da semana em que a tarefa pode ser feita (0=domingo…6=sábado); null = qualquer dia. */
  availableDays: number[] | null;
  /** 'fixed' = só no horário preferido; 'flexible' = o planejador escolhe um horário livre. */
  flexibility: 'fixed' | 'flexible';
  /** Prazo original antes do primeiro adiamento. */
  originalDueDate: string | null;
  /** Quantas vezes a tarefa foi adiada. */
  postponeCount: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProjectStatus = 'active' | 'paused' | 'done';
export interface Project {
  id: ID;
  name: string;
  description: string;
  objective: string;
  status: ProjectStatus;
  dueDate: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
}
export interface ProjectStep {
  id: ID; projectId: ID; title: string; completed: boolean; sortOrder: number; createdAt: string; updatedAt: string;
}
export interface ProjectNote {
  id: ID; projectId: ID; content: string; createdAt: string; updatedAt: string;
}
export interface ProjectWithDetails extends Project {
  steps: ProjectStep[];
  notes: ProjectNote[];
}

export type InboxKind = 'idea' | 'reminder' | 'task' | 'event' | 'note' | 'problem';
export type InboxStatus = 'pending' | 'processed' | 'archived';
export interface InboxItem {
  id: ID;
  content: string;
  kind: InboxKind;
  status: InboxStatus;
  processedTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FixedBlockKind = 'class' | 'commute' | 'commitment' | 'rest' | 'unavailable' | 'custom';
export interface FixedBlock {
  id: ID;
  title: string;
  kind: FixedBlockKind;
  weekdays: number[];
  startTime: string;
  endTime: string;
  location: string;
  subjectId: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: ID;
  entity: string;
  entityId: string | null;
  action: string;
  summary: string;
  createdAt: string;
}

export type MaterialKind = 'note' | 'link' | 'summary' | 'material';
export interface SubjectMaterial {
  id: ID;
  subjectId: ID;
  title: string;
  content: string;
  kind: MaterialKind;
  createdAt: string;
  updatedAt: string;
}

export type PlanBlockStatus = 'suggested' | 'accepted' | 'rejected' | 'done';
export interface PlanBlockItem {
  id: ID;
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  kind: string;
  refId: string | null;
  detail: string;
  status: PlanBlockStatus;
}

export interface Subtask {
  id: ID;
  taskId: ID;
  title: string;
  completed: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskWithSubtasks extends Task {
  subtasks: Subtask[];
}

export interface EventItem {
  id: ID;
  title: string;
  description: string;
  type: 'class' | 'exam' | 'assignment' | 'appointment' | 'workout' | 'personal' | 'other';
  startDate: string; // YYYY-MM-DD
  startTime: string | null;
  endDate: string | null;
  endTime: string | null;
  location: string;
  relatedSubjectId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Subject {
  id: ID;
  name: string;
  teacherName: string;
  description: string;
  color: string;
  period: string;
  workloadHours: number | null;
  status: 'active' | 'archived';
  minGrade: number;
  createdAt: string;
  updatedAt: string;
}

export interface SettingRow {
  key: string;
  value: string;
}

export interface DashboardSummary {
  pendingTasks: TaskWithSubtasks[];
  overdueTasks: TaskWithSubtasks[];
  todayTasks: TaskWithSubtasks[];
  upcomingEvents: EventItem[];
  completedToday: number;
  totalToday: number;
}
export type AssignmentStatus = 'not_started' | 'in_progress' | 'waiting' | 'review' | 'completed' | 'delivered';

export interface Assignment {
  id: ID;
  subjectId: string | null;
  title: string;
  description: string;
  teacherName: string;
  dueDate: string | null;
  priority: Priority;
  status: AssignmentStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentStep {
  id: ID;
  assignmentId: ID;
  title: string;
  completed: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentWithSteps extends Assignment {
  steps: AssignmentStep[];
}
export type FormulaType = 'arithmetic' | 'weighted' | 'sum' | 'custom';

export interface GradingRule {
  id: ID;
  subjectId: ID;
  name: string;
  formulaType: FormulaType;
  formulaText: string;
  passingGrade: number;
}

export interface GradeRow {
  id: ID;
  subjectId: ID;
  name: string;
  score: number | null;
  maxScore: number;
  weight: number;
  date: string | null;
  unit: string;
  type: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRow {
  id: ID;
  subjectId: ID;
  date: string;
  status: 'present' | 'absent' | 'justified';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectWithData extends Subject {
  rule: GradingRule | null;
  grades: GradeRow[];
  attendance: AttendanceRow[];
}
export interface Habit {
  id: ID; name: string; category: string; time: string | null; weekdays: number[] | null;
  frequency: 'daily' | 'weekly'; targetCount: number; reminderEnabled: boolean; active: boolean;
  createdAt: string; updatedAt: string;
}
export interface HabitLog { id: ID; habitId: ID; date: string; completed: boolean; notes: string; createdAt: string; updatedAt: string; }
export interface HabitWithLogs extends Habit { logs: HabitLog[]; }
export interface Note { id: ID; title: string; content: string; category: string; tags: string[]; pinned: boolean; createdAt: string; updatedAt: string; }
export interface Exercise {
  id: ID; workoutId: ID; name: string; muscleGroup: string; setsCount: number; reps: string; weight: string;
  restSeconds: number | null; notes: string; sortOrder: number; createdAt: string; updatedAt: string;
}
export interface Workout { id: ID; name: string; weekday: number | null; notes: string; active: boolean; createdAt: string; updatedAt: string; }
export interface WorkoutWithExercises extends Workout { exercises: Exercise[]; }
export interface WorkoutLog { id: ID; workoutId: string | null; date: string; durationMinutes: number | null; notes: string; createdAt: string; updatedAt: string; }

export type WorkoutSessionStatus = 'active' | 'finished' | 'discarded';
export interface WorkoutSession {
  id: ID; workoutId: ID; startedAt: string; status: WorkoutSessionStatus; endedAt: string | null;
  durationSeconds: number | null; restEndsAt: string | null; restNextLabel: string; workoutLogId: string | null;
  createdAt: string; updatedAt: string;
}
export interface WorkoutSessionSet {
  id: ID; sessionId: ID; exerciseId: string | null; exerciseName: string; setIndex: number;
  weight: number | null; reps: number; rir: number | null; isWarmup: boolean; note: string; completedAt: string;
  createdAt: string; updatedAt: string;
}
/** Sessao ativa com as series ja registradas e a ficha do treino (para a tela de treino em andamento). */
export interface ActiveWorkoutSession extends WorkoutSession { sets: WorkoutSessionSet[]; workout: WorkoutWithExercises | null; }

export type RoutineActivityKind = 'focus' | 'study' | 'meal' | 'exercise' | 'rest' | 'custom';
export interface RoutineActivity {
  id: ID; routineId: ID; title: string; startTime: string; endTime: string;
  kind: RoutineActivityKind; notes: string; sortOrder: number; createdAt: string; updatedAt: string;
}
export interface Routine {
  id: ID; title: string; description: string; daysOfWeek: number[]; color: string; active: boolean;
  createdAt: string; updatedAt: string;
}
export interface RoutineWithActivities extends Routine { activities: RoutineActivity[]; }
export type RoutineLogStatus = 'done' | 'skipped' | 'postponed';
export interface RoutineLog {
  id: ID; routineId: ID; activityId: ID; date: string; status: RoutineLogStatus;
  movedToTime: string | null; createdAt: string; updatedAt: string;
}
