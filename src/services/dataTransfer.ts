import { db, type DbOperation } from '@/database/database';
import { createId, nowIso, todayISO } from '@/utils/date';
import type {
  AssignmentStatus, FormulaType, Priority, RepeatRule, RoutineActivityKind, TaskCategory, TaskStatus,
} from '@/types';

/* ================================================================== */
/* Formato de intercâmbio "central-rotina" v1                          */
/* ================================================================== */

export const EXCHANGE_FORMAT = 'central-rotina';
export const EXCHANGE_VERSION = 1;
export const EXCHANGE_SOURCE = 'central-de-rotina';

export type CategoryKey =
  | 'tasks' | 'assignments' | 'events' | 'habits' | 'routines' | 'subjects'
  | 'notes' | 'workouts' | 'alarms' | 'planBlocks' | 'projects' | 'fixedBlocks' | 'settings';

export const CATEGORY_KEYS: CategoryKey[] = [
  'tasks', 'assignments', 'events', 'habits', 'routines', 'subjects', 'notes', 'workouts', 'alarms', 'planBlocks',
  'projects', 'fixedBlocks', 'settings',
];

export const CATEGORY_LABEL: Record<CategoryKey, string> = {
  tasks: 'Tarefas', assignments: 'Trabalhos', events: 'Eventos', habits: 'Hábitos', routines: 'Rotinas',
  subjects: 'Disciplinas e notas', notes: 'Anotações', workouts: 'Treinos', alarms: 'Alarmes',
  planBlocks: 'Blocos do plano', projects: 'Projetos', fixedBlocks: 'Bloqueios fixos', settings: 'Preferências',
};

export type ExchangeScope = 'all' | 'tasks' | 'routines' | 'habits' | 'events' | 'academic' | 'period';

export interface ExchangeEnvelope {
  format: typeof EXCHANGE_FORMAT;
  version: number;
  type: 'organization_data' | 'full_backup';
  exportedAt: string;
  source: string;
  scope?: string;
  data: Record<string, unknown[]>;
}

export interface ExportOptions {
  scope: ExchangeScope;
  from?: string;
  to?: string;
  now?: Date;
}

const str = (v: unknown, max = 500): string => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : '');
const numOrNull = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const bool = (v: unknown, fallback: boolean): boolean => {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v === 1;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (['1', 'true', 'sim', 'yes', 'ativo', 'active'].includes(s)) return true;
    if (['0', 'false', 'nao', 'não', 'no', 'inativo', 'inactive'].includes(s)) return false;
  }
  return fallback;
};
const intInRange = (v: unknown, min: number, max: number, fallback: number | null): number | null => {
  const n = numOrNull(v);
  if (n === null) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

/* ---------------------------- normalização -------------------------- */

export function normalizeDate(v: unknown): string | null {
  const s = str(v, 40);
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export function normalizeTime(v: unknown): string | null {
  const s = str(v, 20);
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function normalizeWeekdays(v: unknown): number[] | null {
  let arr: unknown[] | null = null;
  if (Array.isArray(v)) arr = v;
  else if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { const p = JSON.parse(v); if (Array.isArray(p)) arr = p; } catch { arr = null; }
  }
  if (!arr) return null;
  const days = arr
    .map((d) => (typeof d === 'number' ? d : Number(String(d).trim())))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

const PRIORITY_MAP: Record<string, Priority> = {
  urgent: 'urgent', urgente: 'urgent', critica: 'urgent', crítica: 'urgent',
  high: 'high', alta: 'high', important: 'high', importante: 'high',
  medium: 'medium', media: 'medium', média: 'medium', normal: 'medium',
  low: 'low', baixa: 'low',
};
export function normalizePriority(v: unknown): Priority {
  const s = str(v, 30).toLowerCase();
  return PRIORITY_MAP[s] ?? 'medium';
}

const CATEGORY_MAP: Record<string, TaskCategory> = {
  school: 'school', escola: 'school', academic: 'school', academico: 'school', acadêmico: 'school', faculdade: 'school',
  study: 'study', studies: 'study', estudo: 'study', estudos: 'study',
  home: 'home', casa: 'home', domestic: 'home', domestica: 'home', doméstica: 'home', domesticos: 'home', domésticos: 'home',
  personal: 'personal', pessoal: 'personal',
  workout: 'workout', workouts: 'workout', treino: 'workout', treinos: 'workout', exercise: 'workout', exercicio: 'workout', exercício: 'workout',
  other: 'other', outros: 'other', outro: 'other',
};
export function normalizeCategory(v: unknown): TaskCategory {
  const s = str(v, 30).toLowerCase();
  return CATEGORY_MAP[s] ?? 'personal';
}

const TASK_STATUS_MAP: Record<string, TaskStatus> = {
  pending: 'pending', pendente: 'pending', todo: 'pending', 'a fazer': 'pending',
  in_progress: 'in_progress', 'em andamento': 'in_progress', doing: 'in_progress', andamento: 'in_progress',
  completed: 'completed', concluida: 'completed', concluída: 'completed', done: 'completed', feita: 'completed',
  postponed: 'postponed', adiada: 'postponed', adiado: 'postponed',
  cancelled: 'cancelled', canceled: 'cancelled', cancelada: 'cancelled',
};
function normalizeTaskStatus(v: unknown): TaskStatus {
  return TASK_STATUS_MAP[str(v, 30).toLowerCase()] ?? 'pending';
}

const ASSIGNMENT_STATUS_MAP: Record<string, AssignmentStatus> = {
  not_started: 'not_started', nao_iniciado: 'not_started', não_iniciado: 'not_started', pendente: 'not_started', pending: 'not_started', todo: 'not_started',
  in_progress: 'in_progress', em_andamento: 'in_progress', 'em andamento': 'in_progress', doing: 'in_progress',
  waiting: 'waiting', aguardando: 'waiting',
  review: 'review', revisao: 'review', revisão: 'review', revisando: 'review',
  completed: 'completed', concluido: 'completed', concluído: 'completed', done: 'completed',
  delivered: 'delivered', entregue: 'delivered',
};
function normalizeAssignmentStatus(v: unknown): AssignmentStatus {
  return ASSIGNMENT_STATUS_MAP[str(v, 30).toLowerCase()] ?? 'not_started';
}

const EVENT_TYPES = ['class', 'exam', 'assignment', 'appointment', 'workout', 'personal', 'other'] as const;
type EventType = typeof EVENT_TYPES[number];
const EVENT_TYPE_MAP: Record<string, EventType> = {
  class: 'class', aula: 'class', aulas: 'class', estudo: 'class', study: 'class',
  exam: 'exam', prova: 'exam', prova_: 'exam', teste: 'exam', test: 'exam',
  assignment: 'assignment', trabalho: 'assignment', entrega: 'assignment', homework: 'assignment',
  appointment: 'appointment', compromisso: 'appointment', consulta: 'appointment', reuniao: 'appointment', reunião: 'appointment', meeting: 'appointment',
  workout: 'workout', treino: 'workout', exercise: 'workout', exercicio: 'workout', exercício: 'workout',
  personal: 'personal', pessoal: 'personal',
  other: 'other', outro: 'other', event: 'other', evento: 'other',
};
function normalizeEventType(v: unknown): EventType {
  return EVENT_TYPE_MAP[str(v, 30).toLowerCase()] ?? 'personal';
}

const REPEAT_RULES = ['none', 'daily', 'weekly', 'monthly', 'weekdays', 'custom'] as const;
function normalizeRepeatRule(v: unknown): RepeatRule {
  const s = str(v, 20).toLowerCase();
  return (REPEAT_RULES as readonly string[]).includes(s) ? (s as RepeatRule) : 'none';
}

const ROUTINE_KINDS: Array<RoutineActivityKind | 'study' | 'meal' | 'exercise' | 'rest'> = ['focus', 'study', 'meal', 'exercise', 'rest', 'custom'];
const ROUTINE_KIND_MAP: Record<string, RoutineActivityKind> = {
  focus: 'focus', foco: 'focus', study: 'study', estudo: 'study', estudos: 'study',
  meal: 'meal', refeicao: 'meal', refeição: 'meal', refeicoes: 'meal', refeições: 'meal', alimentacao: 'meal', alimentação: 'meal',
  exercise: 'exercise', exercicio: 'exercise', exercício: 'exercise', treino: 'exercise', workout: 'exercise',
  rest: 'rest', pausa: 'rest', descanso: 'rest', sleep: 'rest', sono: 'rest',
  custom: 'custom', outro: 'custom', other: 'custom',
};
void ROUTINE_KINDS;
function normalizeRoutineKind(v: unknown): RoutineActivityKind {
  return ROUTINE_KIND_MAP[str(v, 30).toLowerCase()] ?? 'custom';
}

const FORMULA_TYPES: FormulaType[] = ['arithmetic', 'weighted', 'sum', 'custom'];
function normalizeFormulaType(v: unknown): FormulaType {
  const s = str(v, 30).toLowerCase();
  if (s === 'weighted' || s === 'ponderada' || s === 'media_ponderada') return 'weighted';
  if (s === 'sum' || s === 'soma') return 'sum';
  if (s === 'custom' || s === 'personalizada' || s === 'formula') return 'custom';
  return 'arithmetic';
}

/* ---------------------------- tipos normalizados -------------------- */

export interface NSubtask { title: string; completed: boolean }
export interface NTask {
  ref: string | null; key: string; title: string; description: string; category: TaskCategory; priority: Priority;
  status: TaskStatus; dueDate: string | null; dueTime: string | null; repeatRule: RepeatRule; repeatDays: number[] | null;
  reminderMinutes: number | null; estimatedMinutes: number | null; subtasks: NSubtask[];
  preferredTime: string | null; availableDays: number[] | null; flexibility: 'fixed' | 'flexible';
}
export interface NAssignment {
  ref: string | null; key: string; title: string; subjectName: string; description: string; teacherName: string;
  dueDate: string | null; priority: Priority; status: AssignmentStatus; notes: string; steps: NSubtask[];
}
export interface NEvent {
  ref: string | null; key: string; title: string; description: string; type: EventType; startDate: string;
  startTime: string | null; endDate: string | null; endTime: string | null; location: string; subjectName: string;
}
export interface NHabit {
  ref: string | null; key: string; name: string; category: string; time: string | null; weekdays: number[] | null;
  frequency: 'daily' | 'weekly'; targetCount: number; reminderEnabled: boolean; active: boolean;
  logs: Array<{ date: string; notes: string }>; logsProvided: boolean;
}
export interface NRoutine {
  ref: string | null; key: string; title: string; description: string; daysOfWeek: number[]; active: boolean;
  activities: Array<{ title: string; startTime: string; endTime: string; kind: RoutineActivityKind; notes: string }>;
}
export interface NGrade { name: string; score: number | null; maxScore: number; weight: number; date: string | null; unit: string; type: string; notes: string }
export interface NRule { name: string; formulaType: FormulaType; formulaText: string; passingGrade: number }
export interface NAttendance { date: string; status: 'present' | 'absent' | 'justified'; notes: string }
export interface NSubject {
  ref: string | null; key: string; name: string; teacherName: string; description: string; color: string; period: string;
  workloadHours: number | null; minGrade: number; active: boolean;
  grades: NGrade[]; rules: NRule[]; attendance: NAttendance[];
  gradesProvided: boolean; rulesProvided: boolean; attendanceProvided: boolean;
}
export interface NNote { ref: string | null; key: string; title: string; content: string; category: string; tags: string[]; pinned: boolean }
export interface NWorkout {
  ref: string | null; key: string; name: string; weekday: number | null; notes: string; active: boolean;
  exercises: Array<{ name: string; muscleGroup: string; setsCount: number; reps: string; weight: string; restSeconds: number | null; notes: string }>;
  logs: Array<{ date: string; durationMinutes: number | null; notes: string }>; logsProvided: boolean;
}
export interface NAlarm { ref: string | null; key: string; label: string; time: string; weekdays: number[] | null; enabled: boolean; vibrate: boolean; snoozeMinutes: number }
export interface NPlanBlock { ref: string | null; key: string; date: string; startTime: string; endTime: string; title: string; kind: string; detail: string; done: boolean }
export interface NProject {
  ref: string | null; key: string; name: string; description: string; objective: string;
  status: 'active' | 'paused' | 'done'; dueDate: string | null; color: string;
  steps: Array<{ title: string; completed: boolean }>;
  notes: Array<{ content: string }>;
}
export interface NFixedBlock {
  ref: string | null; key: string; title: string; kind: 'class' | 'commute' | 'commitment' | 'rest' | 'unavailable' | 'custom';
  weekdays: number[]; startTime: string; endTime: string; location: string; subjectName: string; active: boolean;
}

export interface NormalizedDataset {
  tasks: NTask[]; assignments: NAssignment[]; events: NEvent[]; habits: NHabit[]; routines: NRoutine[];
  subjects: NSubject[]; notes: NNote[]; workouts: NWorkout[]; alarms: NAlarm[]; planBlocks: NPlanBlock[];
  projects: NProject[]; fixedBlocks: NFixedBlock[];
  settings: Array<{ key: string; value: string }>;
  provided: CategoryKey[];
}

export interface ImportIssue {
  level: 'error' | 'warning';
  category?: CategoryKey | 'file';
  index?: number;
  message: string;
}

export interface ParseResult {
  ok: boolean;
  fatal: boolean;
  envelopeMeta: { format: string; version: number; type: string; exportedAt: string | null; scope: string | null };
  dataset: NormalizedDataset;
  issues: ImportIssue[];
}

export function emptyDataset(): NormalizedDataset {
  return {
    tasks: [], assignments: [], events: [], habits: [], routines: [], subjects: [], notes: [], workouts: [], alarms: [],
    planBlocks: [], projects: [], fixedBlocks: [], settings: [], provided: [],
  };
}

/* ---------------------------- chaves naturais ----------------------- */

const lower = (s: string) => s.trim().toLowerCase();
const WEEKDAY_ORDER = (days: number[] | null) => (days && days.length > 0 ? [...days].sort((a, b) => a - b).join(',') : 'once');

export const taskKey = (title: string, dueDate: string | null) => `${lower(title)}|${dueDate ?? ''}`;
export const assignmentKey = (title: string, dueDate: string | null) => `${lower(title)}|${dueDate ?? ''}`;
export const eventKey = (title: string, startDate: string, startTime: string | null) => `${lower(title)}|${startDate}|${startTime ?? ''}`;
export const habitKey = (name: string) => lower(name);
export const routineKey = (title: string) => lower(title);
export const subjectKey = (name: string) => lower(name);
export const noteKey = (title: string, content: string) => `${lower(title)}|${lower(content).slice(0, 120)}`;
export const workoutKey = (name: string) => lower(name);
export const alarmKey = (label: string, time: string, weekdays: number[] | null) => `${lower(label)}|${time}|${WEEKDAY_ORDER(weekdays)}`;
export const planBlockKey = (date: string, startTime: string, title: string) => `${date}|${startTime}|${lower(title)}`;
export const projectKey = (name: string) => lower(name);
export const fixedBlockKey = (title: string, weekdays: number[], startTime: string) => `${lower(title)}|${WEEKDAY_ORDER(weekdays)}|${startTime}`;
export const workoutLogKey = (workoutName: string, date: string) => `${lower(workoutName)}|${date}`;

/* ---------------------------- parsing / validação ------------------- */

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function stripCodeFence(text: string): string {
  const t = text.trim();
  const fence = /```(?:json|JSON)?\s*([\s\S]*?)```/m.exec(t);
  if (fence && fence[1]) return fence[1].trim();
  return t;
}

/** Extrai JSON de um texto colado (aceita cercas markdown e texto ao redor). */
export function extractJson(input: string): unknown {
  const cleaned = stripCodeFence(input);
  try { return JSON.parse(cleaned); } catch { /* tenta recorte */ }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return JSON.parse(cleaned.slice(start, end + 1));
  }
  throw new Error('Não encontrei um objeto JSON válido no conteúdo.');
}

export function parseExchange(input: string | unknown): ParseResult {
  const issues: ImportIssue[] = [];
  const dataset = emptyDataset();
  const meta = { format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, type: 'organization_data', exportedAt: null as string | null, scope: null as string | null };
  let raw: unknown;
  if (typeof input === 'string') {
    try { raw = extractJson(input); }
    catch (err) {
      return { ok: false, fatal: true, envelopeMeta: meta, dataset, issues: [{ level: 'error', category: 'file', message: err instanceof Error ? err.message : 'JSON inválido.' }] };
    }
  } else raw = input;

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, fatal: true, envelopeMeta: meta, dataset, issues: [{ level: 'error', category: 'file', message: 'O arquivo precisa conter um objeto JSON na raiz.' }] };
  }
  const root = raw as Record<string, unknown>;
  if (root.format !== undefined && root.format !== EXCHANGE_FORMAT) {
    return { ok: false, fatal: true, envelopeMeta: meta, dataset, issues: [{ level: 'error', category: 'file', message: `Formato não reconhecido: "${String(root.format)}". Esperado: "${EXCHANGE_FORMAT}".` }] };
  }
  if (root.format === undefined) {
    issues.push({ level: 'warning', category: 'file', message: `Campo "format" ausente — assumindo "${EXCHANGE_FORMAT}". Inclua "format": "${EXCHANGE_FORMAT}" para maior compatibilidade.` });
  }
  if (root.version !== undefined) {
    const v = Number(root.version);
    if (!Number.isFinite(v) || v < 1) {
      return { ok: false, fatal: true, envelopeMeta: meta, dataset, issues: [{ level: 'error', category: 'file', message: 'Campo "version" inválido.' }] };
    }
    if (v > EXCHANGE_VERSION) {
      return { ok: false, fatal: true, envelopeMeta: meta, dataset, issues: [{ level: 'error', category: 'file', message: `Versão ${v} mais nova que a suportada (${EXCHANGE_VERSION}). Atualize o aplicativo antes de importar.` }] };
    }
    meta.version = v;
  } else {
    issues.push({ level: 'warning', category: 'file', message: 'Campo "version" ausente — assumindo versão 1.' });
  }
  if (root.type !== undefined) meta.type = String(root.type);
  if (meta.type === 'full_backup') {
    return { ok: false, fatal: true, envelopeMeta: meta, dataset, issues: [{ level: 'error', category: 'file', message: 'Este arquivo é um backup completo. Use "Restaurar backup" em Dados.' }] };
  }
  if (meta.type !== 'organization_data') {
    issues.push({ level: 'warning', category: 'file', message: `Tipo "${meta.type}" não é padrão; tentei interpretar como organization_data.` });
  }
  meta.exportedAt = typeof root.exportedAt === 'string' ? root.exportedAt : null;
  meta.scope = typeof root.scope === 'string' ? root.scope : null;

  let data: Record<string, unknown>;
  if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) {
    data = root.data as Record<string, unknown>;
  } else {
    data = root;
    issues.push({ level: 'warning', category: 'file', message: 'Objeto "data" ausente — procurando listas diretamente na raiz.' });
  }

  const knownListKeys: CategoryKey[] = [...CATEGORY_KEYS];
  const presentKeys = knownListKeys.filter((k) => data[k] !== undefined && data[k] !== null);
  if (presentKeys.length === 0) {
    return {
      ok: false, fatal: true, envelopeMeta: meta, dataset,
      issues: [...issues, { level: 'error', category: 'file', message: 'Nenhuma lista reconhecida encontrada (tasks, routines, habits, events, subjects…).' }],
    };
  }
  for (const k of knownListKeys) {
    if (data[k] !== undefined && !Array.isArray(data[k])) {
      issues.push({ level: 'error', category: k, message: `"${k}" deveria ser uma lista; foi ignorado.` });
    }
  }

  /* ------------------------------ tarefas ------------------------------ */
  const taskSeen = new Set<string>();
  asArray(data.tasks).forEach((item, index) => {
    const where = { category: 'tasks' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Item de tarefa não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.titulo);
    if (!title) { issues.push({ level: 'error', ...where, message: 'Tarefa sem "title" — ignorada.' }); return; }
    const dueRaw = o.dueDate ?? o.due_date ?? o.data ?? o.prazo;
    const dueDate = normalizeDate(dueRaw);
    if (dueRaw && !dueDate) issues.push({ level: 'warning', ...where, message: `Data inválida em "${title}" (esperado AAAA-MM-DD); prazo ignorado.` });
    const dueTimeRaw = o.dueTime ?? o.due_time ?? o.hora;
    const dueTime = normalizeTime(dueTimeRaw);
    if (dueTimeRaw && !dueTime) issues.push({ level: 'warning', ...where, message: `Horário inválido em "${title}" (esperado HH:mm); horário ignorado.` });
    const priorityRaw = o.priority ?? o.prioridade;
    const priority = normalizePriority(priorityRaw);
    if (priorityRaw && normalizePriority(priorityRaw) === 'medium' && !['medium', 'media', 'média', 'normal'].includes(str(priorityRaw).toLowerCase())) {
      issues.push({ level: 'warning', ...where, message: `Prioridade desconhecida "${str(priorityRaw)}" em "${title}"; usando média.` });
    }
    let repeatDays = normalizeWeekdays(o.repeatDays ?? o.repeat_days ?? o.weekdays ?? o.diasDaSemana);
    if (repeatDays && repeatDays.length === 0) repeatDays = null;
    const subtasks = asArray(o.subtasks).map((s) => {
      if (typeof s === 'string') return { title: s.trim(), completed: false };
      const so = (s ?? {}) as Record<string, unknown>;
      return { title: str(so.title ?? so.titulo), completed: bool(so.completed ?? so.concluida, false) };
    }).filter((s) => s.title);
    const key = taskKey(title, dueDate);
    if (taskSeen.has(key)) {
      issues.push({ level: 'warning', ...where, message: `Tarefa duplicada no arquivo: "${title}"${dueDate ? ` (${dueDate})` : ''} — a segunda cópia será ignorada.` });
      return;
    }
    taskSeen.add(key);
    dataset.tasks.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, title, description: str(o.description ?? o.descricao, 2000),
      category: normalizeCategory(o.category ?? o.categoria), priority, status: normalizeTaskStatus(o.status),
      dueDate, dueTime, repeatRule: normalizeRepeatRule(o.repeatRule ?? o.repeat_rule),
      repeatDays, reminderMinutes: intInRange(o.reminderMinutes ?? o.reminder_minutes, 0, 10080, null),
      estimatedMinutes: intInRange(o.estimatedMinutes ?? o.estimated_minutes ?? o.duracaoMinutos ?? o.durationMinutes, 1, 1440, null),
      subtasks,
      preferredTime: normalizeTime(o.preferredTime ?? o.preferred_time ?? o.horarioPreferido),
      availableDays: (() => {
        const days = normalizeWeekdays(o.availableDays ?? o.available_days ?? o.diasDisponiveis);
        return days && days.length > 0 ? days : null;
      })(),
      flexibility: str(o.flexibility ?? o.flexibilidade).toLowerCase() === 'fixed' ? 'fixed' : 'flexible',
    });
  });

  /* ------------------------------ disciplinas ------------------------- */
  const subjectSeen = new Set<string>();
  asArray(data.subjects).forEach((item, index) => {
    const where = { category: 'subjects' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Disciplina não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const name = str(o.name ?? o.nome);
    if (!name) { issues.push({ level: 'error', ...where, message: 'Disciplina sem "name" — ignorada.' }); return; }
    const key = subjectKey(name);
    if (subjectSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Disciplina duplicada no arquivo: "${name}" — a segunda cópia será ignorada.` }); return; }
    subjectSeen.add(key);
    const gradesRaw = o.grades ?? o.notas;
    const grades: NGrade[] = [];
    if (Array.isArray(gradesRaw)) {
      gradesRaw.forEach((g, gi) => {
        if (!g || typeof g !== 'object') { issues.push({ level: 'error', category: 'subjects', index, message: `Nota inválida em "${name}" (#${gi + 1}).` }); return; }
        const go = g as Record<string, unknown>;
        const gname = str(go.name ?? go.nome ?? go.title);
        if (!gname) { issues.push({ level: 'error', category: 'subjects', index, message: `Nota sem nome em "${name}" — ignorada.` }); return; }
        const score = go.score === null || go.score === undefined || go.score === '' ? null : numOrNull(go.score ?? go.nota);
        if (go.score !== undefined && go.score !== null && go.score !== '' && score === null) issues.push({ level: 'warning', category: 'subjects', index, message: `Nota inválida em "${gname}" (${name}); tratada como "não avaliada".` });
        grades.push({
          name: gname, score, maxScore: numOrNull(go.maxScore ?? go.max_score) ?? 10, weight: Math.max(0.01, numOrNull(go.weight ?? go.peso) ?? 1),
          date: normalizeDate(go.date ?? go.data), unit: str(go.unit ?? go.unidade, 60), type: str(go.type ?? go.tipo, 40) || 'prova', notes: str(go.notes ?? go.observacoes, 1000),
        });
      });
    }
    const rulesRaw = o.gradingRules ?? o.regras ?? o.rules;
    const rules: NRule[] = [];
    if (Array.isArray(rulesRaw)) {
      rulesRaw.forEach((r, ri) => {
        if (!r || typeof r !== 'object') return;
        const ro = r as Record<string, unknown>;
        rules.push({
          name: str(ro.name ?? ro.nome) || `Regra ${ri + 1}`, formulaType: normalizeFormulaType(ro.formulaType ?? ro.formula_type ?? ro.tipo),
          formulaText: str(ro.formulaText ?? ro.formula_text ?? ro.formula, 300), passingGrade: Math.max(0, Math.min(10, numOrNull(ro.passingGrade ?? ro.passing_grade ?? ro.media) ?? 6)),
        });
      });
    }
    const attRaw = o.attendance ?? o.frequencia;
    const attendance: NAttendance[] = [];
    if (Array.isArray(attRaw)) {
      attRaw.forEach((a, ai) => {
        if (!a || typeof a !== 'object') return;
        const ao = a as Record<string, unknown>;
        const date = normalizeDate(ao.date ?? ao.data);
        if (!date) { issues.push({ level: 'warning', category: 'subjects', index, message: `Frequência sem data válida em "${name}" (#${ai + 1}) — ignorada.` }); return; }
        const s = str(ao.status).toLowerCase();
        const status = s === 'absent' || s === 'falta' || s === 'ausente' ? 'absent' : s === 'justified' || s === 'justificada' || s === 'justificado' ? 'justified' : 'present';
        attendance.push({ date, status, notes: str(ao.notes ?? ao.observacoes, 500) });
      });
    }
    dataset.subjects.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, name, teacherName: str(o.teacherName ?? o.teacher_name ?? o.professor, 120),
      description: str(o.description ?? o.descricao, 1000), color: str(o.color ?? o.cor, 20) || '#3b82f6', period: str(o.period ?? o.periodo, 60),
      workloadHours: intInRange(o.workloadHours ?? o.workload_hours ?? o.cargaHoraria, 0, 5000, null),
      minGrade: Math.max(0, Math.min(10, numOrNull(o.minGrade ?? o.min_grade ?? o.mediaMinima) ?? 6)), active: str(o.status).toLowerCase() !== 'archived',
      grades, rules, attendance,
      gradesProvided: Array.isArray(gradesRaw), rulesProvided: Array.isArray(rulesRaw), attendanceProvided: Array.isArray(attRaw),
    });
  });

  /* ------------------------------ trabalhos --------------------------- */
  const assignmentSeen = new Set<string>();
  asArray(data.assignments).forEach((item, index) => {
    const where = { category: 'assignments' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Trabalho não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.titulo);
    if (!title) { issues.push({ level: 'error', ...where, message: 'Trabalho sem "title" — ignorado.' }); return; }
    const dueRaw = o.dueDate ?? o.due_date ?? o.prazo;
    const dueDate = normalizeDate(dueRaw);
    if (dueRaw && !dueDate) issues.push({ level: 'warning', ...where, message: `Prazo inválido em "${title}"; ignorado.` });
    const key = assignmentKey(title, dueDate);
    if (assignmentSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Trabalho duplicado no arquivo: "${title}" — ignorado.` }); return; }
    assignmentSeen.add(key);
    const steps = asArray(o.steps ?? o.etapas).map((s) => {
      if (typeof s === 'string') return { title: s.trim(), completed: false };
      const so = (s ?? {}) as Record<string, unknown>;
      return { title: str(so.title ?? so.titulo), completed: bool(so.completed ?? so.concluida, false) };
    }).filter((s) => s.title);
    dataset.assignments.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, title,
      subjectName: str(o.subjectName ?? o.subject ?? o.disciplina, 120), description: str(o.description ?? o.descricao ?? o.descricao, 2000),
      teacherName: str(o.teacherName ?? o.professor, 120), dueDate, priority: normalizePriority(o.priority ?? o.prioridade),
      status: normalizeAssignmentStatus(o.status), notes: str(o.notes ?? o.observacoes, 2000), steps,
    });
  });

  /* ------------------------------ eventos ----------------------------- */
  const eventSeen = new Set<string>();
  asArray(data.events).forEach((item, index) => {
    const where = { category: 'events' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Evento não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.titulo);
    if (!title) { issues.push({ level: 'error', ...where, message: 'Evento sem "title" — ignorado.' }); return; }
    const startRaw = o.startDate ?? o.start_date ?? o.date ?? o.data;
    const startDate = normalizeDate(startRaw);
    if (!startDate) { issues.push({ level: 'error', ...where, message: `Evento "${title}" sem data inicial válida (AAAA-MM-DD) — ignorado.` }); return; }
    const startTimeRaw = o.startTime ?? o.start_time ?? o.horaInicio;
    const startTime = normalizeTime(startTimeRaw);
    if (startTimeRaw && !startTime) issues.push({ level: 'warning', ...where, message: `Horário inicial inválido em "${title}"; ignorado.` });
    let endDate = normalizeDate(o.endDate ?? o.end_date ?? o.dataFim);
    let endTimeRaw = o.endTime ?? o.end_time ?? o.horaFim;
    let endTime = normalizeTime(endTimeRaw);
    if (endDate && endDate < startDate) { issues.push({ level: 'warning', ...where, message: `Data final anterior ao início em "${title}"; ignorada.` }); endDate = null; }
    if (endTimeRaw && !endTime) { issues.push({ level: 'warning', ...where, message: `Horário final inválido em "${title}"; ignorado.` }); endTime = null; }
    if (startTime && endTime && (!endDate || endDate === startDate) && endTime <= startTime) {
      issues.push({ level: 'warning', ...where, message: `Horário final anterior ao início em "${title}"; horário final ignorado.` });
      endTime = null;
    }
    const key = eventKey(title, startDate, startTime);
    if (eventSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Evento duplicado no arquivo: "${title}" em ${startDate} — ignorado.` }); return; }
    eventSeen.add(key);
    dataset.events.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, title, description: str(o.description ?? o.descricao, 2000),
      type: normalizeEventType(o.type ?? o.tipo), startDate, startTime, endDate, endTime,
      location: str(o.location ?? o.local, 200), subjectName: str(o.subjectName ?? o.disciplina, 120),
    });
  });

  /* ------------------------------ hábitos ----------------------------- */
  const habitSeen = new Set<string>();
  asArray(data.habits).forEach((item, index) => {
    const where = { category: 'habits' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Hábito não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const name = str(o.name ?? o.title ?? o.nome);
    if (!name) { issues.push({ level: 'error', ...where, message: 'Hábito sem "name" — ignorado.' }); return; }
    const key = habitKey(name);
    if (habitSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Hábito duplicado no arquivo: "${name}" — ignorado.` }); return; }
    habitSeen.add(key);
    const logsRaw = o.logs ?? o.registros;
    const logs: Array<{ date: string; notes: string }> = [];
    if (Array.isArray(logsRaw)) {
      const seenDates = new Set<string>();
      logsRaw.forEach((l) => {
        const lo = typeof l === 'string' ? { date: l } : ((l ?? {}) as Record<string, unknown>);
        const date = normalizeDate(lo.date ?? lo.data);
        if (!date) { issues.push({ level: 'warning', ...where, message: `Registro de hábito com data inválida em "${name}" — ignorado.` }); return; }
        if (lo.completed !== undefined && !bool(lo.completed, true)) return;
        if (seenDates.has(date)) return;
        seenDates.add(date);
        logs.push({ date, notes: str(lo.notes, 500) });
      });
    }
    let weekdays = normalizeWeekdays(o.weekdays ?? o.daysOfWeek ?? o.diasDaSemana);
    if (weekdays && weekdays.length === 0) weekdays = null;
    dataset.habits.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, name, category: normalizeCategory(o.category ?? o.categoria) || 'personal',
      time: normalizeTime(o.time ?? o.horario), weekdays, frequency: str(o.frequency ?? o.frequencia).toLowerCase() === 'weekly' ? 'weekly' : 'daily',
      targetCount: intInRange(o.targetCount ?? o.target_count, 1, 99, 1) ?? 1, reminderEnabled: bool(o.reminderEnabled ?? o.reminder_enabled, false),
      active: bool(o.active ?? o.ativo, true), logs, logsProvided: Array.isArray(logsRaw),
    });
  });

  /* ------------------------------ rotinas ----------------------------- */
  const routineSeen = new Set<string>();
  asArray(data.routines).forEach((item, index) => {
    const where = { category: 'routines' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Rotina não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.name ?? o.titulo);
    if (!title) { issues.push({ level: 'error', ...where, message: 'Rotina sem "title" — ignorada.' }); return; }
    const key = routineKey(title);
    if (routineSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Rotina duplicada no arquivo: "${title}" — ignorada.` }); return; }
    const daysRaw = normalizeWeekdays(o.daysOfWeek ?? o.days_of_week ?? o.diasDaSemana);
    const daysOfWeek = daysRaw && daysRaw.length > 0 ? daysRaw : [0, 1, 2, 3, 4, 5, 6];
    if (daysRaw && daysRaw.length === 0) issues.push({ level: 'warning', ...where, message: `Rotina "${title}" sem dias válidos; usando todos os dias.` });
    const activities: NRoutine['activities'] = [];
    asArray(o.activities ?? o.atividades).forEach((a, ai) => {
      const ao = typeof a === 'string' ? { title: a } : ((a ?? {}) as Record<string, unknown>);
      const atitle = str(ao.title ?? ao.titulo ?? ao.name);
      const startTime = normalizeTime(ao.startTime ?? ao.start_time ?? ao.inicio);
      const endTime = normalizeTime(ao.endTime ?? ao.end_time ?? ao.fim);
      if (!atitle) { issues.push({ level: 'error', category: 'routines', index, message: `Atividade sem título em "${title}" (#${ai + 1}) — ignorada.` }); return; }
      if (!startTime || !endTime) { issues.push({ level: 'error', category: 'routines', index, message: `Atividade "${atitle}" (${title}) precisa de startTime e endTime válidos — ignorada.` }); return; }
      if (endTime <= startTime) { issues.push({ level: 'error', category: 'routines', index, message: `Atividade "${atitle}" (${title}) termina antes de começar — ignorada.` }); return; }
      activities.push({ title: atitle, startTime, endTime, kind: normalizeRoutineKind(ao.kind ?? ao.tipo), notes: str(ao.notes ?? ao.observacoes, 500) });
    });
    if (activities.length === 0) {
      issues.push({ level: 'error', ...where, message: `Rotina "${title}" não tem nenhuma atividade válida — ignorada.` });
      return;
    }
    routineSeen.add(key);
    dataset.routines.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, title, description: str(o.description ?? o.descricao, 1000),
      daysOfWeek, active: bool(o.active ?? o.ativo, true), activities,
    });
  });

  /* ------------------------------ anotações --------------------------- */
  const noteSeen = new Set<string>();
  asArray(data.notes).forEach((item, index) => {
    const where = { category: 'notes' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Anotação não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.titulo);
    if (!title) { issues.push({ level: 'error', ...where, message: 'Anotação sem "title" — ignorada.' }); return; }
    const content = str(o.content ?? o.conteudo, 20000);
    const key = noteKey(title, content);
    if (noteSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Anotação duplicada no arquivo: "${title}" — ignorada.` }); return; }
    noteSeen.add(key);
    const tagsRaw = o.tags;
    const tags = Array.isArray(tagsRaw) ? tagsRaw.map((t) => str(t, 30)).filter(Boolean) : [];
    dataset.notes.push({ ref: typeof o.ref === 'string' ? o.ref : null, key, title, content, category: normalizeCategory(o.category ?? o.categoria) === 'personal' ? str(o.category ?? o.categoria, 30) || 'personal' : normalizeCategory(o.category ?? o.categoria), tags, pinned: bool(o.pinned ?? o.fixada, false) });
  });

  /* ------------------------------ treinos ----------------------------- */
  const workoutSeen = new Set<string>();
  asArray(data.workouts).forEach((item, index) => {
    const where = { category: 'workouts' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Treino não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const name = str(o.name ?? o.title ?? o.nome);
    if (!name) { issues.push({ level: 'error', ...where, message: 'Treino sem "name" — ignorado.' }); return; }
    const key = workoutKey(name);
    if (workoutSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Treino duplicado no arquivo: "${name}" — ignorado.` }); return; }
    workoutSeen.add(key);
    const weekdayRaw = o.weekday;
    const weekday = weekdayRaw === null || weekdayRaw === undefined || weekdayRaw === '' ? null : intInRange(weekdayRaw, 0, 6, null);
    const exercises = asArray(o.exercises ?? o.exercicios).map((e) => {
      if (typeof e === 'string') return { name: e.trim(), muscleGroup: '', setsCount: 3, reps: '', weight: '', restSeconds: null, notes: '' };
      const eo = (e ?? {}) as Record<string, unknown>;
      return {
        name: str(eo.name ?? eo.nome), muscleGroup: str(eo.muscleGroup ?? eo.muscle_group ?? eo.grupoMuscular, 60),
        setsCount: intInRange(eo.setsCount ?? eo.sets ?? eo.series, 1, 50, 3) ?? 3, reps: str(eo.reps ?? eo.repeticoes, 30),
        weight: str(eo.weight ?? eo.carga, 30), restSeconds: intInRange(eo.restSeconds ?? eo.rest_seconds ?? eo.descanso, 0, 3600, null),
        notes: str(eo.notes ?? eo.observacoes, 500),
      };
    }).filter((e) => e.name);
    const logsRaw = o.logs ?? o.historico;
    const logs: NWorkout['logs'] = [];
    if (Array.isArray(logsRaw)) {
      const seen = new Set<string>();
      logsRaw.forEach((l) => {
        const lo = (l ?? {}) as Record<string, unknown>;
        const date = normalizeDate(lo.date ?? lo.data);
        if (!date) { issues.push({ level: 'warning', ...where, message: `Sessão de treino sem data válida em "${name}" — ignorada.` }); return; }
        if (seen.has(date)) return;
        seen.add(date);
        logs.push({ date, durationMinutes: intInRange(lo.durationMinutes ?? lo.duration_minutes ?? lo.duracao, 1, 1440, null), notes: str(lo.notes, 500) });
      });
    }
    dataset.workouts.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, name, weekday, notes: str(o.notes ?? o.observacoes, 1000),
      active: bool(o.active ?? o.ativo, true), exercises, logs, logsProvided: Array.isArray(logsRaw),
    });
  });

  /* ------------------------------ alarmes ----------------------------- */
  const alarmSeen = new Set<string>();
  asArray(data.alarms).forEach((item, index) => {
    const where = { category: 'alarms' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Alarme não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const label = str(o.label ?? o.title ?? o.nome);
    const time = normalizeTime(o.time ?? o.horario);
    if (!label || !time) { issues.push({ level: 'error', ...where, message: `Alarme inválido (precisa de "label" e "time" HH:mm)${label ? ` em "${label}"` : ''} — ignorado.` }); return; }
    let weekdays = normalizeWeekdays(o.weekdays ?? o.daysOfWeek);
    if (weekdays && weekdays.length === 0) weekdays = null;
    const key = alarmKey(label, time, weekdays);
    if (alarmSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Alarme duplicado no arquivo: "${label}" às ${time} — ignorado.` }); return; }
    alarmSeen.add(key);
    dataset.alarms.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, label, time, weekdays,
      enabled: bool(o.enabled ?? o.ativo, true), vibrate: bool(o.vibrate ?? o.vibrar, true),
      snoozeMinutes: intInRange(o.snoozeMinutes ?? o.snooze_minutes, 1, 60, 10) ?? 10,
    });
  });

  /* ------------------------------ plano ------------------------------- */
  const planSeen = new Set<string>();
  asArray(data.planBlocks ?? data.plan_blocks).forEach((item, index) => {
    const where = { category: 'planBlocks' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Bloco de plano não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.titulo);
    const date = normalizeDate(o.date ?? o.data);
    const startTime = normalizeTime(o.startTime ?? o.start_time ?? o.inicio);
    const endTime = normalizeTime(o.endTime ?? o.end_time ?? o.fim);
    if (!title || !date || !startTime || !endTime || endTime <= startTime) {
      issues.push({ level: 'error', ...where, message: 'Bloco do plano inválido (precisa de title, date, startTime e endTime válidos) — ignorado.' });
      return;
    }
    const key = planBlockKey(date, startTime, title);
    if (planSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Bloco duplicado no arquivo: "${title}" (${date} ${startTime}) — ignorado.` }); return; }
    planSeen.add(key);
    const kind = str(o.kind, 20);
    dataset.planBlocks.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, date, startTime, endTime, title,
      kind: ['task', 'assignment', 'habit', 'custom', 'break', 'routine'].includes(kind) ? kind : 'custom',
      detail: str(o.detail ?? o.detalhe, 300), done: bool(o.done ?? o.concluido, false),
    });
  });

  /* ------------------------------ projetos ---------------------------- */
  const projectSeen = new Set<string>();
  asArray(data.projects).forEach((item, index) => {
    const where = { category: 'projects' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Projeto não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const name = str(o.name ?? o.title ?? o.nome);
    if (!name) { issues.push({ level: 'error', ...where, message: 'Projeto sem "name" — ignorado.' }); return; }
    const key = projectKey(name);
    if (projectSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Projeto duplicado no arquivo: "${name}" — ignorado.` }); return; }
    projectSeen.add(key);
    const statusRaw = str(o.status, 20).toLowerCase();
    const status = statusRaw === 'paused' || statusRaw === 'pausado' ? 'paused'
      : statusRaw === 'done' || statusRaw === 'concluido' || statusRaw === 'concluído' ? 'done' : 'active';
    const steps = asArray(o.steps ?? o.etapas).map((step) => {
      if (typeof step === 'string') return { title: step.trim(), completed: false };
      const so = (step ?? {}) as Record<string, unknown>;
      return { title: str(so.title ?? so.titulo), completed: bool(so.completed ?? so.concluida, false) };
    }).filter((step) => step.title);
    const notes = asArray(o.notes ?? o.anotacoes).map((note) => {
      if (typeof note === 'string') return { content: note.trim() };
      const no = (note ?? {}) as Record<string, unknown>;
      return { content: str(no.content ?? no.conteudo ?? no.text, 4000) };
    }).filter((note) => note.content);
    dataset.projects.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, name,
      description: str(o.description ?? o.descricao, 2000),
      objective: str(o.objective ?? o.objetivo, 1000),
      status, dueDate: normalizeDate(o.dueDate ?? o.due_date ?? o.prazo),
      color: str(o.color ?? o.cor, 30) || 'sage', steps, notes,
    });
  });

  /* ------------------------------ bloqueios fixos --------------------- */
  const blockSeen = new Set<string>();
  asArray(data.fixedBlocks ?? data.blocks ?? data.fixed_blocks).forEach((item, index) => {
    const where = { category: 'fixedBlocks' as const, index };
    if (!item || typeof item !== 'object') { issues.push({ level: 'error', ...where, message: 'Bloqueio fixo não é um objeto.' }); return; }
    const o = item as Record<string, unknown>;
    const title = str(o.title ?? o.titulo);
    if (!title) { issues.push({ level: 'error', ...where, message: 'Bloqueio fixo sem "title" — ignorado.' }); return; }
    const startTime = normalizeTime(o.startTime ?? o.start_time ?? o.inicio);
    const endTime = normalizeTime(o.endTime ?? o.end_time ?? o.fim);
    if (!startTime || !endTime) { issues.push({ level: 'error', ...where, message: `Bloqueio "${title}" precisa de startTime e endTime válidos — ignorado.` }); return; }
    if (endTime <= startTime) { issues.push({ level: 'error', ...where, message: `Bloqueio "${title}" termina antes de começar — ignorado.` }); return; }
    const weekdays = normalizeWeekdays(o.weekdays ?? o.daysOfWeek ?? o.diasDaSemana) ?? [];
    if (weekdays.length === 0) { issues.push({ level: 'error', ...where, message: `Bloqueio "${title}" precisa de weekdays (0=domingo…6=sábado) — ignorado.` }); return; }
    const key = fixedBlockKey(title, weekdays, startTime);
    if (blockSeen.has(key)) { issues.push({ level: 'warning', ...where, message: `Bloqueio duplicado no arquivo: "${title}" (${startTime}) — ignorado.` }); return; }
    blockSeen.add(key);
    const kindRaw = str(o.kind ?? o.tipo, 30).toLowerCase();
    const kind = (['class', 'commute', 'commitment', 'rest', 'unavailable', 'custom'] as const).includes(kindRaw as any)
      ? (kindRaw as NFixedBlock['kind']) : 'commitment';
    dataset.fixedBlocks.push({
      ref: typeof o.ref === 'string' ? o.ref : null, key, title, kind, weekdays, startTime, endTime,
      location: str(o.location ?? o.local, 200), subjectName: str(o.subjectName ?? o.disciplina, 120),
      active: bool(o.active ?? o.ativo, true),
    });
  });

  /* ------------------------------ preferências ------------------------ */
  if (Array.isArray(data.settings)) {
    const allowed = new Set([
      'user_name', 'day_start', 'sleep_time', 'academic_min_grade', 'attendance_min_percent',
      'notifications_enabled', 'sound_enabled', 'vibration_enabled', 'life_mode',
      'auto_done_enabled', 'auto_done_after_minutes',
      'integration_weather', 'integration_holidays', 'integration_city', 'integration_lat', 'integration_lon',
      'integration_currency',
      'user_avatar', 'user_tagline', 'greeting_tone', 'ui_density', 'ui_style', 'profile_onboarded',
    ]);
    const seen = new Set<string>();
    data.settings.forEach((s) => {
      if (!s || typeof s !== 'object') return;
      const so = s as Record<string, unknown>;
      const k = str(so.key, 60);
      if (!k || !allowed.has(k)) return; // tema e chaves desconhecidas não são importados por segurança
      if (seen.has(k)) return;
      seen.add(k);
      dataset.settings.push({ key: k, value: str(so.value, 500) });
    });
  }

  dataset.provided = knownListKeys.filter((k) => (dataset[k] as unknown[]).length > 0);
  const totalItems = dataset.provided.reduce((sum, k) => sum + (dataset[k] as unknown[]).length, 0);
  if (totalItems === 0) {
    issues.push({ level: 'error', category: 'file', message: 'Nenhum registro válido para importar. Corrija os itens indicados e tente novamente.' });
    return { ok: false, fatal: false, envelopeMeta: meta, dataset, issues };
  }
  return { ok: true, fatal: false, envelopeMeta: meta, dataset, issues };
}

/* ---------------------------- snapshot / plano ---------------------- */

export interface SnapshotEntry { key: string; id: string }
export type ExistingSnapshot = Record<CategoryKey, SnapshotEntry[]>;

export async function collectSnapshot(): Promise<ExistingSnapshot> {
  const [tasks, assignments, events, habits, routines, subjects, notes, workouts, alarms, plan, wlogs, projects, blocks] = await Promise.all([
    db.query<any>('SELECT id, title, due_date FROM tasks'),
    db.query<any>('SELECT id, title, due_date FROM assignments'),
    db.query<any>('SELECT id, title, start_date, start_time FROM events'),
    db.query<any>('SELECT id, name FROM habits'),
    db.query<any>('SELECT id, title FROM routines'),
    db.query<any>('SELECT id, name FROM subjects'),
    db.query<any>('SELECT id, title, content FROM notes'),
    db.query<any>('SELECT id, name FROM workouts'),
    db.query<any>('SELECT id, label, time, weekdays FROM alarms'),
    db.query<any>('SELECT id, date, start_time, title FROM plan_blocks'),
    db.query<any>('SELECT wl.id, wl.date, w.name AS workout_name FROM workout_logs wl LEFT JOIN workouts w ON w.id = wl.workout_id'),
    db.query<any>('SELECT id, name FROM projects'),
    db.query<any>('SELECT id, title, weekdays, start_time FROM fixed_blocks'),
  ]);
  const snap: ExistingSnapshot = {
    tasks: [], assignments: [], events: [], habits: [], routines: [], subjects: [], notes: [], workouts: [], alarms: [],
    planBlocks: [], projects: [], fixedBlocks: [], settings: [],
  };
  for (const r of tasks) snap.tasks.push({ key: taskKey(String(r.title), r.due_date ?? null), id: String(r.id) });
  for (const r of assignments) snap.assignments.push({ key: assignmentKey(String(r.title), r.due_date ?? null), id: String(r.id) });
  for (const r of events) snap.events.push({ key: eventKey(String(r.title), String(r.start_date), r.start_time ?? null), id: String(r.id) });
  for (const r of habits) snap.habits.push({ key: habitKey(String(r.name)), id: String(r.id) });
  for (const r of routines) snap.routines.push({ key: routineKey(String(r.title)), id: String(r.id) });
  for (const r of subjects) snap.subjects.push({ key: subjectKey(String(r.name)), id: String(r.id) });
  for (const r of notes) snap.notes.push({ key: noteKey(String(r.title), String(r.content ?? '')), id: String(r.id) });
  for (const r of workouts) snap.workouts.push({ key: workoutKey(String(r.name)), id: String(r.id) });
  for (const r of alarms) snap.alarms.push({ key: alarmKey(String(r.label), String(r.time).slice(0, 5), normalizeWeekdays(r.weekdays)), id: String(r.id) });
  for (const r of plan) snap.planBlocks.push({ key: planBlockKey(String(r.date), String(r.start_time).slice(0, 5), String(r.title)), id: String(r.id) });
  for (const r of projects) snap.projects.push({ key: projectKey(String(r.name)), id: String(r.id) });
  for (const r of blocks) snap.fixedBlocks.push({ key: fixedBlockKey(String(r.title), normalizeWeekdays(r.weekdays) ?? [], String(r.start_time).slice(0, 5)), id: String(r.id) });
  for (const r of wlogs) {
    if (!r.workout_name) continue;
    snap.workouts.push({ key: workoutLogKey(String(r.workout_name), String(r.date)), id: String(r.id) });
  }
  return snap;
}

export type ImportMode = 'add' | 'update' | 'replace';
export type PlannedAction = 'add' | 'update' | 'skip' | 'remove';

export interface PlannedChange {
  category: CategoryKey;
  action: PlannedAction;
  label: string;
  reason?: string;
  /** Índice no dataset normalizado (para aplicar). */
  index?: number;
}
export interface CategorySummary { add: number; update: number; skip: number; remove: number }
export interface ImportPlan {
  mode: ImportMode;
  selected: CategoryKey[];
  changes: PlannedChange[];
  summary: Record<CategoryKey, CategorySummary>;
  totals: CategorySummary;
}

const emptySummary = (): CategorySummary => ({ add: 0, update: 0, skip: 0, remove: 0 });

export function itemLabel(category: CategoryKey, dataset: NormalizedDataset, index: number): string {
  const item = (dataset[category] as any[])[index];
  if (!item) return '';
  switch (category) {
    case 'tasks': case 'assignments': case 'routines': case 'notes': case 'planBlocks': case 'subjects': return item.title ?? item.name;
    case 'events': return `${item.title} (${item.startDate}${item.startTime ? ` ${item.startTime}` : ''})`;
    case 'habits': case 'workouts': case 'projects': return item.name;
    case 'fixedBlocks': return `${item.title} (${item.startTime}–${item.endTime})`;
    case 'alarms': return `${item.label} — ${item.time}`;
    case 'settings': return item.key;
    default: return '';
  }
}

/** Calcula o plano de importação sem tocar no banco. */
export function planImport(
  dataset: NormalizedDataset,
  mode: ImportMode,
  selected: CategoryKey[],
  snapshot: ExistingSnapshot,
): ImportPlan {
  const changes: PlannedChange[] = [];
  const summary = {} as Record<CategoryKey, CategorySummary>;
  const totals = emptySummary();
  for (const k of CATEGORY_KEYS) summary[k] = emptySummary();
  const cats = Array.from(new Set(selected));

  for (const category of cats) {
    const items = dataset[category] as any[];
    if (!Array.isArray(items) || items.length === 0) continue;
    const existingKeys = new Map<string, string>();
    for (const e of snapshot[category] ?? []) existingKeys.set(e.key, e.id);
    const fileSeen = new Set<string>();

    // Em "substituir", os registros atuais da categoria são removidos (exceto preferências).
    if (mode === 'replace') {
      if (category === 'settings') {
        changes.push({ category, action: 'skip', label: 'Preferências não são substituídas; apenas atualizadas.', reason: 'modo substituir não se aplica a preferências' });
      } else {
        // Para treinos, o snapshot inclui também sessões (chave com "|"); o total substituído é o de treinos.
        const removeTotal = category === 'workouts'
          ? new Set(snapshot.workouts.filter((w) => !w.key.includes('|')).map((w) => w.key)).size
          : existingKeys.size;
        if (removeTotal > 0) {
          changes.push({ category, action: 'remove', label: `${CATEGORY_LABEL[category]}: ${removeTotal} registro(s) atual(is) serão removidos`, reason: 'substituição explícita da categoria' });
          summary[category].remove = removeTotal;
          totals.remove += removeTotal;
        }
      }
    }

    items.forEach((item, index) => {
      const key = String(item.key);
      const label = itemLabel(category, dataset, index);
      if (fileSeen.has(key)) {
        changes.push({ category, action: 'skip', label, reason: 'duplicado dentro do próprio arquivo', index });
        summary[category].skip++; totals.skip++;
        return;
      }
      fileSeen.add(key);
      const exists = existingKeys.has(key);
      if (mode === 'add' && exists) {
        changes.push({ category, action: 'skip', label, reason: 'já existe no aplicativo (duplicata)', index });
        summary[category].skip++; totals.skip++;
      } else if (mode === 'update' && exists) {
        changes.push({ category, action: 'update', label, reason: 'corresponde a um registro existente', index });
        summary[category].update++; totals.update++;
      } else {
        changes.push({ category, action: 'add', label, reason: mode === 'replace' ? 'novo após substituição' : exists ? 'não corresponde ao existente' : 'novo', index });
        summary[category].add++; totals.add++;
      }
    });
  }
  return { mode, selected: cats, changes, summary, totals };
}

/* ================================================================== */
/* Aplicação no banco (SQLite local)                                   */
/* ================================================================== */

const nowStamp = () => nowIso();

function subtaskInsertOps(taskId: string, subtasks: NSubtask[], ts: string): DbOperation[] {
  return subtasks.map((s, i) => ({
    sql: 'INSERT INTO subtasks (id, task_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [createId(), taskId, s.title, s.completed ? 1 : 0, i, ts, ts],
  }));
}
function stepInsertOps(assignmentId: string, steps: NSubtask[], ts: string): DbOperation[] {
  return steps.map((s, i) => ({
    sql: 'INSERT INTO assignment_steps (id, assignment_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [createId(), assignmentId, s.title, s.completed ? 1 : 0, i, ts, ts],
  }));
}
function projectStepInsertOps(projectId: string, steps: NProject['steps'], ts: string): DbOperation[] {
  return steps.map((s, i) => ({
    sql: 'INSERT INTO project_steps (id, project_id, title, completed, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [createId(), projectId, s.title, s.completed ? 1 : 0, i, ts, ts],
  }));
}
function projectNoteInsertOps(projectId: string, notes: NProject['notes'], ts: string): DbOperation[] {
  return notes.map((n) => ({
    sql: 'INSERT INTO project_notes (id, project_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    params: [createId(), projectId, n.content, ts, ts],
  }));
}
function activityInsertOps(routineId: string, activities: NRoutine['activities'], ts: string): DbOperation[] {
  return activities.map((a, i) => ({
    sql: 'INSERT INTO routine_activities (id, routine_id, title, start_time, end_time, kind, notes, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    params: [createId(), routineId, a.title, a.startTime, a.endTime, a.kind, a.notes, i, ts, ts],
  }));
}
function exerciseInsertOps(workoutId: string, exercises: NWorkout['exercises'], ts: string): DbOperation[] {
  return exercises.map((e, i) => ({
    sql: `INSERT INTO exercises (id, workout_id, name, muscle_group, sets_count, reps, weight, rest_seconds, notes, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [createId(), workoutId, e.name, e.muscleGroup, e.setsCount, e.reps, e.weight, e.restSeconds, e.notes, i, ts, ts],
  }));
}
function gradeInsertOps(subjectId: string, grades: NGrade[], ts: string): DbOperation[] {
  return grades.map((g) => ({
    sql: `INSERT INTO grades (id, subject_id, name, score, max_score, weight, date, unit, type, notes, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [createId(), subjectId, g.name, g.score, g.maxScore, g.weight, g.date, g.unit, g.type, g.notes, ts, ts],
  }));
}
function attendanceInsertOps(subjectId: string, rows: NAttendance[], ts: string): DbOperation[] {
  return rows.map((a) => ({
    sql: 'INSERT INTO attendance (id, subject_id, date, status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [createId(), subjectId, a.date, a.status, a.notes, ts, ts],
  }));
}
function ruleInsertOps(subjectId: string, rules: NRule[], minGrade: number, ts: string): DbOperation[] {
  return rules.map((r) => ({
    sql: `INSERT INTO grading_rules (id, subject_id, name, formula_type, formula_text, passing_grade, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [createId(), subjectId, r.name, r.formulaType, r.formulaType === 'custom' ? r.formulaText : null, r.passingGrade ?? minGrade, ts, ts],
  }));
}

export interface ApplyResult {
  added: number;
  updated: number;
  skipped: number;
  removed: number;
  /** Avisos surgidos durante a aplicação (ex.: disciplina criada automaticamente). */
  notes: string[];
  /** Nomes de disciplinas criadas automaticamente para manter vínculos. */
  createdSubjects: string[];
}

/**
 * Executa o plano de importação em uma única transação no SQLite local.
 * Em "substituir", apenas as categorias selecionadas são apagadas — nunca tudo silenciosamente.
 */
export async function applyImport(dataset: NormalizedDataset, plan: ImportPlan): Promise<ApplyResult> {
  const ts = nowStamp();
  const ops: DbOperation[] = [];
  const result: ApplyResult = { added: 0, updated: 0, skipped: 0, removed: 0, notes: [], createdSubjects: [] };
  const existing = await collectSnapshot();
  const idByKey = new Map<CategoryKey, Map<string, string>>();
  for (const cat of CATEGORY_KEYS) idByKey.set(cat, new Map((existing[cat] ?? []).map((e) => [e.key, e.id])));

  // Disciplinas existentes (para resolver subjectName em trabalhos, eventos, notas e frequência)
  const subjectRows = await db.query<any>('SELECT id, name FROM subjects');
  const subjectIds = new Map<string, string>();
  for (const s of subjectRows) subjectIds.set(subjectKey(String(s.name)), String(s.id));
  const resolveSubject = (name: string, createIfMissing: boolean): string | null => {
    const key = subjectKey(name);
    if (!key) return null;
    const found = subjectIds.get(key);
    if (found) return found;
    if (!createIfMissing) return null;
    const id = createId();
    subjectIds.set(key, id);
    ops.push({
      sql: `INSERT INTO subjects (id, name, teacher_name, description, color, period, workload_hours, status, min_grade, created_at, updated_at)
            VALUES (?, ?, '', '', '#3b82f6', '', NULL, 'active', 6, ?, ?)`,
      params: [id, name.trim(), ts, ts],
    });
    result.createdSubjects.push(name.trim());
    return id;
  };

  // Se substituindo disciplinas, os vínculos existentes deixam de existir: limpa o mapa antes.
  if (plan.mode === 'replace' && plan.selected.includes('subjects')) {
    subjectIds.clear();
  }

  // Ordem de aplicação: configurações, disciplinas, e depois os demais registros.
  const order: CategoryKey[] = ['settings', 'subjects', 'projects', 'fixedBlocks', 'tasks', 'habits', 'routines', 'events', 'assignments', 'workouts', 'notes', 'alarms', 'planBlocks'];

  for (const category of order) {
    if (!plan.selected.includes(category)) continue;
    const catChanges = plan.changes.filter((c) => c.category === category);

    // Remoções de substituição
    const removes = catChanges.filter((c) => c.action === 'remove');
    if (removes.length > 0) {
      for (const rm of removes) result.removed += 0; // contabilizado abaixo pelo plano
      result.removed += plan.summary[category].remove;
      switch (category) {
        case 'tasks': ops.push({ sql: 'DELETE FROM tasks' }); break;
        case 'assignments': ops.push({ sql: 'DELETE FROM assignments' }); break;
        case 'events': ops.push({ sql: 'DELETE FROM events' }); break;
        case 'habits': ops.push({ sql: 'DELETE FROM habits' }); break;
        case 'routines': ops.push({ sql: 'DELETE FROM routines' }); break;
        case 'subjects': ops.push({ sql: 'DELETE FROM subjects' }); break;
        case 'notes': ops.push({ sql: 'DELETE FROM notes' }); break;
        case 'workouts': ops.push({ sql: 'DELETE FROM workout_logs' }); ops.push({ sql: 'DELETE FROM workouts' }); break;
        case 'alarms': ops.push({ sql: 'DELETE FROM alarms' }); break;
        case 'planBlocks': ops.push({ sql: 'DELETE FROM plan_blocks' }); break;
        case 'projects': ops.push({ sql: 'DELETE FROM project_steps' }); ops.push({ sql: 'DELETE FROM project_notes' }); ops.push({ sql: 'DELETE FROM projects' }); break;
        case 'fixedBlocks': ops.push({ sql: 'DELETE FROM fixed_blocks' }); break;
        default: break;
      }
      idByKey.set(category, new Map());
    }

    for (const change of catChanges) {
      if (change.action === 'remove') continue;
      if (change.action === 'skip' || change.index === undefined) { result.skipped++; continue; }
      const isUpdate = change.action === 'update';
      const idKey = category === 'settings' ? 'settings' : category;
      const existingId = isUpdate ? idByKey.get(idKey)?.get(keyOfItem(category, dataset, change.index)) ?? undefined : undefined;

      switch (category) {
        case 'settings': {
          const s = dataset.settings[change.index]!;
          ops.push({
            sql: 'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
            params: [s.key, s.value, ts],
          });
          if (isUpdate) result.updated++; else result.added++;
          break;
        }
        case 'subjects': {
          const s = dataset.subjects[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: `UPDATE subjects SET name = ?, teacher_name = ?, description = ?, color = ?, period = ?, workload_hours = ?, status = ?, min_grade = ?, updated_at = ? WHERE id = ?`,
              params: [s.name, s.teacherName, s.description, s.color, s.period, s.workloadHours, s.active ? 'active' : 'archived', s.minGrade, ts, id],
            });
            if (s.gradesProvided) { ops.push({ sql: 'DELETE FROM grades WHERE subject_id = ?', params: [id] }, ...gradeInsertOps(id, s.grades, ts)); }
            if (s.attendanceProvided) { ops.push({ sql: 'DELETE FROM attendance WHERE subject_id = ?', params: [id] }, ...attendanceInsertOps(id, s.attendance, ts)); }
            if (s.rulesProvided) { ops.push({ sql: 'DELETE FROM grading_rules WHERE subject_id = ?', params: [id] }, ...ruleInsertOps(id, s.rules, s.minGrade, ts)); }
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO subjects (id, name, teacher_name, description, color, period, workload_hours, status, min_grade, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [id, s.name, s.teacherName, s.description, s.color, s.period, s.workloadHours, s.active ? 'active' : 'archived', s.minGrade, ts, ts],
            });
            ops.push(...gradeInsertOps(id, s.grades, ts), ...attendanceInsertOps(id, s.attendance, ts),
              ...ruleInsertOps(id, s.rules, s.minGrade, ts));
            result.added++;
          }
          subjectIds.set(s.key, id);
          idByKey.get('subjects')!.set(s.key, id);
          break;
        }
        case 'tasks': {
          const t = dataset.tasks[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: `UPDATE tasks SET title = ?, description = ?, due_date = ?, due_time = ?, priority = ?, category = ?, status = ?, repeat_rule = ?, repeat_days = ?,
                    reminder_minutes = ?, estimated_minutes = ?, preferred_time = ?, available_days = ?, flexibility = ?,
                    completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, ?) ELSE NULL END, updated_at = ? WHERE id = ?`,
              params: [t.title, t.description, t.dueDate, t.dueTime, t.priority, t.category, t.status, t.repeatRule, t.repeatDays ? JSON.stringify(t.repeatDays) : null,
                t.reminderMinutes, t.estimatedMinutes, t.preferredTime, t.availableDays ? JSON.stringify(t.availableDays) : null, t.flexibility,
                t.status, ts, ts, id],
            });
            ops.push({ sql: 'DELETE FROM subtasks WHERE task_id = ?', params: [id] }, ...subtaskInsertOps(id, t.subtasks, ts));
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO tasks (id, title, description, due_date, due_time, priority, category, status, repeat_rule, repeat_days,
                    reminder_minutes, estimated_minutes, preferred_time, available_days, flexibility, completed_at, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [id, t.title, t.description, t.dueDate, t.dueTime, t.priority, t.category, t.status, t.repeatRule,
                t.repeatDays ? JSON.stringify(t.repeatDays) : null, t.reminderMinutes, t.estimatedMinutes,
                t.preferredTime, t.availableDays ? JSON.stringify(t.availableDays) : null, t.flexibility,
                t.status === 'completed' ? ts : null, ts, ts],
            });
            ops.push(...subtaskInsertOps(id, t.subtasks, ts));
            result.added++;
          }
          idByKey.get('tasks')!.set(t.key, id);
          break;
        }
        case 'habits': {
          const h = dataset.habits[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: `UPDATE habits SET name = ?, category = ?, time = ?, weekdays = ?, frequency = ?, target_count = ?, reminder_enabled = ?, active = ?, updated_at = ? WHERE id = ?`,
              params: [h.name, h.category, h.time, h.weekdays ? JSON.stringify(h.weekdays) : null, h.frequency, h.targetCount, h.reminderEnabled ? 1 : 0, h.active ? 1 : 0, ts, id],
            });
            if (h.logsProvided) {
              ops.push({ sql: 'DELETE FROM habit_logs WHERE habit_id = ?', params: [id] });
              for (const l of h.logs) ops.push({
                sql: 'INSERT INTO habit_logs (id, habit_id, date, completed, notes, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)',
                params: [createId(), id, l.date, l.notes, ts, ts],
              });
            }
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO habits (id, name, category, time, weekdays, frequency, target_count, reminder_enabled, active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [id, h.name, h.category, h.time, h.weekdays ? JSON.stringify(h.weekdays) : null, h.frequency, h.targetCount, h.reminderEnabled ? 1 : 0, h.active ? 1 : 0, ts, ts],
            });
            for (const l of h.logs) ops.push({
              sql: 'INSERT INTO habit_logs (id, habit_id, date, completed, notes, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)',
              params: [createId(), id, l.date, l.notes, ts, ts],
            });
            result.added++;
          }
          idByKey.get('habits')!.set(h.key, id);
          break;
        }
        case 'routines': {
          const r = dataset.routines[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE routines SET title = ?, description = ?, days_of_week = ?, active = ?, updated_at = ? WHERE id = ?',
              params: [r.title, r.description, JSON.stringify(r.daysOfWeek), r.active ? 1 : 0, ts, id],
            });
            ops.push({ sql: 'DELETE FROM routine_activities WHERE routine_id = ?', params: [id] }, ...activityInsertOps(id, r.activities, ts));
            result.updated++;
          } else {
            ops.push({
              sql: 'INSERT INTO routines (id, title, description, days_of_week, color, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
              params: [id, r.title, r.description, JSON.stringify(r.daysOfWeek), 'sage', r.active ? 1 : 0, ts, ts],
            });
            ops.push(...activityInsertOps(id, r.activities, ts));
            result.added++;
          }
          idByKey.get('routines')!.set(r.key, id);
          break;
        }
        case 'events': {
          const e = dataset.events[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          const subjectId = resolveSubject(e.subjectName, false);
          if (isUpdate && existingId) {
            ops.push({
              sql: `UPDATE events SET title = ?, description = ?, type = ?, start_date = ?, start_time = ?, end_date = ?, end_time = ?, location = ?, related_subject_id = ?, updated_at = ? WHERE id = ?`,
              params: [e.title, e.description, e.type, e.startDate, e.startTime, e.endDate, e.endTime, e.location, subjectId, ts, id],
            });
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO events (id, title, description, type, start_date, start_time, end_date, end_time, location, related_subject_id, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [id, e.title, e.description, e.type, e.startDate, e.startTime, e.endDate, e.endTime, e.location, subjectId, ts, ts],
            });
            result.added++;
          }
          idByKey.get('events')!.set(e.key, id);
          break;
        }
        case 'assignments': {
          const a = dataset.assignments[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          const subjectId = resolveSubject(a.subjectName, true);
          if (isUpdate && existingId) {
            ops.push({
              sql: `UPDATE assignments SET subject_id = ?, title = ?, description = ?, teacher_name = ?, due_date = ?, priority = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?`,
              params: [subjectId, a.title, a.description, a.teacherName, a.dueDate, a.priority, a.status, a.notes, ts, id],
            });
            ops.push({ sql: 'DELETE FROM assignment_steps WHERE assignment_id = ?', params: [id] }, ...stepInsertOps(id, a.steps, ts));
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO assignments (id, subject_id, title, description, teacher_name, due_date, priority, status, notes, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [id, subjectId, a.title, a.description, a.teacherName, a.dueDate, a.priority, a.status, a.notes, ts, ts],
            });
            ops.push(...stepInsertOps(id, a.steps, ts));
            result.added++;
          }
          idByKey.get('assignments')!.set(a.key, id);
          break;
        }
        case 'workouts': {
          const w = dataset.workouts[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE workouts SET name = ?, weekday = ?, notes = ?, active = ?, updated_at = ? WHERE id = ?',
              params: [w.name, w.weekday, w.notes, w.active ? 1 : 0, ts, id],
            });
            ops.push({ sql: 'DELETE FROM exercises WHERE workout_id = ?', params: [id] }, ...exerciseInsertOps(id, w.exercises, ts));
            if (w.logsProvided) {
              ops.push({ sql: 'DELETE FROM workout_logs WHERE workout_id = ?', params: [id] });
              for (const l of w.logs) ops.push({
                sql: 'INSERT INTO workout_logs (id, workout_id, date, duration_minutes, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                params: [createId(), id, l.date, l.durationMinutes, l.notes, ts, ts],
              });
            }
            result.updated++;
          } else {
            ops.push({
              sql: 'INSERT INTO workouts (id, name, weekday, notes, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
              params: [id, w.name, w.weekday, w.notes, w.active ? 1 : 0, ts, ts],
            });
            ops.push(...exerciseInsertOps(id, w.exercises, ts));
            for (const l of w.logs) ops.push({
              sql: 'INSERT INTO workout_logs (id, workout_id, date, duration_minutes, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
              params: [createId(), id, l.date, l.durationMinutes, l.notes, ts, ts],
            });
            result.added++;
          }
          idByKey.get('workouts')!.set(w.key, id);
          break;
        }
        case 'notes': {
          const n = dataset.notes[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE notes SET title = ?, content = ?, category = ?, tags = ?, pinned = ?, updated_at = ? WHERE id = ?',
              params: [n.title, n.content, n.category, JSON.stringify(n.tags), n.pinned ? 1 : 0, ts, id],
            });
            result.updated++;
          } else {
            ops.push({
              sql: 'INSERT INTO notes (id, title, content, category, tags, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
              params: [id, n.title, n.content, n.category, JSON.stringify(n.tags), n.pinned ? 1 : 0, ts, ts],
            });
            result.added++;
          }
          idByKey.get('notes')!.set(n.key, id);
          break;
        }
        case 'alarms': {
          const a = dataset.alarms[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          const weekdays = a.weekdays ? JSON.stringify(a.weekdays) : null;
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE alarms SET label = ?, time = ?, weekdays = ?, enabled = ?, vibrate = ?, snooze_minutes = ?, updated_at = ? WHERE id = ?',
              params: [a.label, a.time, weekdays, a.enabled ? 1 : 0, a.vibrate ? 1 : 0, a.snoozeMinutes, ts, id],
            });
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO alarms (id, label, time, weekdays, enabled, vibrate, sound, snooze_minutes, next_trigger_at, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'default', ?, NULL, ?, ?)`,
              params: [id, a.label, a.time, weekdays, a.enabled ? 1 : 0, a.vibrate ? 1 : 0, a.snoozeMinutes, ts, ts],
            });
            result.added++;
          }
          idByKey.get('alarms')!.set(a.key, id);
          break;
        }
        case 'planBlocks': {
          const b = dataset.planBlocks[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE plan_blocks SET date = ?, start_time = ?, end_time = ?, title = ?, kind = ?, detail = ?, done = ?, updated_at = ? WHERE id = ?',
              params: [b.date, b.startTime, b.endTime, b.title, b.kind, b.detail, b.done ? 1 : 0, ts, id],
            });
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO plan_blocks (id, date, start_time, end_time, title, kind, ref_id, detail, done, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
              params: [id, b.date, b.startTime, b.endTime, b.title, b.kind, b.detail, b.done ? 1 : 0, ts, ts],
            });
            result.added++;
          }
          idByKey.get('planBlocks')!.set(b.key, id);
          break;
        }
        case 'projects': {
          const pr = dataset.projects[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE projects SET name = ?, description = ?, objective = ?, status = ?, due_date = ?, color = ?, updated_at = ? WHERE id = ?',
              params: [pr.name, pr.description, pr.objective, pr.status, pr.dueDate, pr.color, ts, id],
            });
            ops.push({ sql: 'DELETE FROM project_steps WHERE project_id = ?', params: [id] });
            ops.push({ sql: 'DELETE FROM project_notes WHERE project_id = ?', params: [id] });
            result.updated++;
          } else {
            ops.push({
              sql: 'INSERT INTO projects (id, name, description, objective, status, due_date, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              params: [id, pr.name, pr.description, pr.objective, pr.status, pr.dueDate, pr.color, ts, ts],
            });
            result.added++;
          }
          ops.push(...projectStepInsertOps(id, pr.steps, ts), ...projectNoteInsertOps(id, pr.notes, ts));
          idByKey.get('projects')!.set(pr.key, id);
          break;
        }
        case 'fixedBlocks': {
          const fb = dataset.fixedBlocks[change.index]!;
          const id = isUpdate && existingId ? existingId : createId();
          const subjectId = resolveSubject(fb.subjectName, false);
          const weekdays = JSON.stringify(fb.weekdays);
          if (isUpdate && existingId) {
            ops.push({
              sql: 'UPDATE fixed_blocks SET title = ?, kind = ?, weekdays = ?, start_time = ?, end_time = ?, location = ?, subject_id = ?, active = ?, updated_at = ? WHERE id = ?',
              params: [fb.title, fb.kind, weekdays, fb.startTime, fb.endTime, fb.location, subjectId, fb.active ? 1 : 0, ts, id],
            });
            result.updated++;
          } else {
            ops.push({
              sql: `INSERT INTO fixed_blocks (id, title, kind, weekdays, start_time, end_time, location, subject_id, active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [id, fb.title, fb.kind, weekdays, fb.startTime, fb.endTime, fb.location, subjectId, fb.active ? 1 : 0, ts, ts],
            });
            result.added++;
          }
          idByKey.get('fixedBlocks')!.set(fb.key, id);
          break;
        }
        default: break;
      }
    }
  }

  if (ops.length > 0) await db.batch(ops);
  if (result.createdSubjects.length > 0) {
    const unique = Array.from(new Set(result.createdSubjects));
    result.notes.push(`Disciplina(s) criada(s) automaticamente para manter vínculos: ${unique.join(', ')}.`);
  }
  return result;
}

function keyOfItem(category: CategoryKey, dataset: NormalizedDataset, index: number): string {
  const item = (dataset[category] as any[])[index];
  return String(item?.key ?? '');
}

/* ================================================================== */
/* Exportação                                                          */
/* ================================================================== */

function parseJsonArray(v: unknown): any[] {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string' || !v.trim()) return [];
  try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; }
}

export async function buildExportData(opts: ExportOptions): Promise<Record<string, unknown[]>> {
  const { scope } = opts;
  const from = opts.from || '0000-01-01';
  const to = opts.to || '9999-12-31';
  const data: Record<string, unknown[]> = {};
  const inPeriod = (d: string | null | undefined) => !!d && d >= from && d <= to;
  const wants = (k: CategoryKey): boolean => {
    if (scope === 'all') return true;
    if (scope === 'tasks') return k === 'tasks';
    if (scope === 'routines') return k === 'routines';
    if (scope === 'habits') return k === 'habits';
    if (scope === 'events') return k === 'events';
    if (scope === 'academic') return ['subjects', 'assignments', 'events', 'tasks'].includes(k);
    if (scope === 'period') return ['tasks', 'assignments', 'events', 'planBlocks', 'habits', 'workouts', 'notes', 'routines'].includes(k);
    return false;
  };

  const subjectNames = new Map<string, string>();
  for (const s of await db.query<any>('SELECT id, name FROM subjects')) subjectNames.set(String(s.id), String(s.name));

  if (wants('tasks')) {
    const rows = await db.query<any>('SELECT * FROM tasks ORDER BY created_at ASC');
    const subs = await db.query<any>('SELECT * FROM subtasks ORDER BY sort_order ASC, created_at ASC');
    const byTask = new Map<string, any[]>();
    for (const s of subs) { const arr = byTask.get(String(s.task_id)) ?? []; arr.push(s); byTask.set(String(s.task_id), arr); }
    data.tasks = rows
      .filter((r) => {
        if (scope === 'academic') return r.category === 'school' || r.category === 'study';
        if (scope === 'period') return inPeriod(r.due_date) || inPeriod(String(r.completed_at ?? '').slice(0, 10) || null) || (!r.due_date && inPeriod(String(r.created_at ?? '').slice(0, 10)));
        return true;
      })
      .map((r) => ({
        ref: String(r.id), title: r.title, description: r.description ?? '', category: r.category, priority: r.priority, status: r.status,
        dueDate: r.due_date ?? null, dueTime: r.due_time ?? null, estimatedMinutes: r.estimated_minutes ?? null,
        repeatRule: r.repeat_rule ?? 'none', repeatDays: parseJsonArray(r.repeat_days).length ? parseJsonArray(r.repeat_days) : null,
        reminderMinutes: r.reminder_minutes ?? null, completedAt: r.completed_at ?? null,
        preferredTime: r.preferred_time ?? null,
        availableDays: parseJsonArray(r.available_days).length ? parseJsonArray(r.available_days) : null,
        flexibility: r.flexibility ?? 'flexible',
        subtasks: (byTask.get(String(r.id)) ?? []).map((s) => ({ title: s.title, completed: Number(s.completed) === 1 })),
      }));
  }

  if (wants('subjects')) {
    const subjects = await db.query<any>('SELECT * FROM subjects ORDER BY created_at ASC');
    const grades = await db.query<any>('SELECT * FROM grades ORDER BY created_at ASC');
    const rules = await db.query<any>('SELECT * FROM grading_rules ORDER BY created_at ASC');
    const att = await db.query<any>('SELECT * FROM attendance ORDER BY date ASC');
    data.subjects = subjects.map((s) => ({
      ref: String(s.id), name: s.name, teacherName: s.teacher_name ?? '', description: s.description ?? '', color: s.color ?? '#3b82f6',
      period: s.period ?? '', workloadHours: s.workload_hours ?? null, minGrade: s.min_grade ?? 6, status: s.status ?? 'active',
      gradingRules: rules.filter((r) => String(r.subject_id) === String(s.id)).map((r) => ({
        name: r.name, formulaType: r.formula_type, formulaText: r.formula_text ?? '', passingGrade: r.passing_grade ?? 6,
      })),
      grades: grades.filter((g) => String(g.subject_id) === String(s.id)).map((g) => ({
        name: g.name, score: g.score ?? null, maxScore: g.max_score ?? 10, weight: g.weight ?? 1, date: g.date ?? null,
        unit: g.unit ?? '', type: g.type ?? 'prova', notes: g.notes ?? '',
      })),
      attendance: att.filter((a) => String(a.subject_id) === String(s.id)).map((a) => ({ date: a.date, status: a.status, notes: a.notes ?? '' })),
    }));
  }

  if (wants('assignments')) {
    const rows = await db.query<any>('SELECT * FROM assignments ORDER BY created_at ASC');
    const steps = await db.query<any>('SELECT * FROM assignment_steps ORDER BY sort_order ASC, created_at ASC');
    data.assignments = rows
      .filter((r) => scope !== 'period' || inPeriod(r.due_date) || inPeriod(String(r.created_at ?? '').slice(0, 10)))
      .map((r) => ({
        ref: String(r.id), title: r.title, description: r.description ?? '', subjectName: r.subject_id ? subjectNames.get(String(r.subject_id)) ?? '' : '',
        teacherName: r.teacher_name ?? '', dueDate: r.due_date ?? null, priority: r.priority, status: r.status, notes: r.notes ?? '',
        steps: steps.filter((s) => String(s.assignment_id) === String(r.id)).map((s) => ({ title: s.title, completed: Number(s.completed) === 1 })),
      }));
  }

  if (wants('events')) {
    const rows = await db.query<any>('SELECT * FROM events ORDER BY start_date ASC, start_time ASC');
    data.events = rows
      .filter((r) => {
        if (scope === 'academic') return ['class', 'exam', 'assignment'].includes(String(r.type)) || !!r.related_subject_id;
        if (scope === 'period') return inPeriod(r.start_date);
        return true;
      })
      .map((r) => ({
        ref: String(r.id), title: r.title, description: r.description ?? '', type: r.type, startDate: r.start_date, startTime: r.start_time ?? null,
        endDate: r.end_date ?? null, endTime: r.end_time ?? null, location: r.location ?? '',
        subjectName: r.related_subject_id ? subjectNames.get(String(r.related_subject_id)) ?? '' : '',
      }));
  }

  if (wants('habits')) {
    const habits = await db.query<any>('SELECT * FROM habits ORDER BY created_at ASC');
    const logs = await db.query<any>('SELECT * FROM habit_logs WHERE completed = 1 ORDER BY date ASC');
    data.habits = habits.map((h) => ({
      ref: String(h.id), name: h.name, category: h.category ?? 'personal', time: h.time ?? null,
      weekdays: parseJsonArray(h.weekdays).length ? parseJsonArray(h.weekdays) : null, frequency: h.frequency ?? 'daily',
      targetCount: h.target_count ?? 1, reminderEnabled: Number(h.reminder_enabled) === 1, active: Number(h.active) === 1,
      logs: logs.filter((l) => String(l.habit_id) === String(h.id) && (scope !== 'period' || inPeriod(l.date)))
        .map((l) => ({ date: l.date, notes: l.notes ?? '' })),
    }));
  }

  if (wants('routines')) {
    const routines = await db.query<any>('SELECT * FROM routines ORDER BY created_at ASC');
    const acts = await db.query<any>('SELECT * FROM routine_activities ORDER BY start_time ASC, sort_order ASC');
    data.routines = routines.map((r) => ({
      ref: String(r.id), title: r.title, description: r.description ?? '', daysOfWeek: parseJsonArray(r.days_of_week), active: Number(r.active) === 1,
      activities: acts.filter((a) => String(a.routine_id) === String(r.id)).map((a) => ({
        title: a.title, startTime: String(a.start_time).slice(0, 5), endTime: String(a.end_time).slice(0, 5), kind: a.kind ?? 'custom', notes: a.notes ?? '',
      })),
    }));
  }

  if (wants('projects')) {
    const projects = await db.query<any>('SELECT * FROM projects ORDER BY created_at ASC');
    const steps = await db.query<any>('SELECT * FROM project_steps ORDER BY sort_order ASC, created_at ASC');
    const pnotes = await db.query<any>('SELECT * FROM project_notes ORDER BY created_at ASC');
    data.projects = projects.map((pr) => ({
      ref: String(pr.id), name: pr.name, description: pr.description ?? '', objective: pr.objective ?? '',
      status: pr.status ?? 'active', dueDate: pr.due_date ?? null, color: pr.color ?? 'sage',
      steps: steps.filter((s) => String(s.project_id) === String(pr.id)).map((s) => ({ title: s.title, completed: Number(s.completed) === 1 })),
      notes: pnotes.filter((n) => String(n.project_id) === String(pr.id)).map((n) => ({ content: n.content ?? '' })),
    }));
  }

  if (wants('fixedBlocks')) {
    const rows = await db.query<any>('SELECT * FROM fixed_blocks ORDER BY start_time ASC, title ASC');
    data.fixedBlocks = rows.map((b) => ({
      ref: String(b.id), title: b.title, kind: b.kind ?? 'commitment', weekdays: parseJsonArray(b.weekdays),
      startTime: String(b.start_time).slice(0, 5), endTime: String(b.end_time).slice(0, 5),
      location: b.location ?? '', subjectName: b.subject_id ? subjectNames.get(String(b.subject_id)) ?? '' : '',
      active: Number(b.active) === 1,
    }));
  }

  if (wants('notes')) {
    const rows = await db.query<any>('SELECT * FROM notes ORDER BY created_at ASC');
    data.notes = rows
      .filter((r) => scope !== 'period' || inPeriod(String(r.updated_at ?? '').slice(0, 10)))
      .map((r) => ({
        ref: String(r.id), title: r.title, content: r.content ?? '', category: r.category ?? 'personal',
        tags: parseJsonArray(r.tags), pinned: Number(r.pinned) === 1,
      }));
  }

  if (wants('workouts')) {
    const workouts = await db.query<any>('SELECT * FROM workouts ORDER BY created_at ASC');
    const exercises = await db.query<any>('SELECT * FROM exercises ORDER BY sort_order ASC, created_at ASC');
    const logs = await db.query<any>('SELECT * FROM workout_logs ORDER BY date ASC');
    data.workouts = workouts.map((w) => ({
      ref: String(w.id), name: w.name, weekday: w.weekday ?? null, notes: w.notes ?? '', active: Number(w.active) === 1,
      exercises: exercises.filter((e) => String(e.workout_id) === String(w.id)).map((e) => ({
        name: e.name, muscleGroup: e.muscle_group ?? '', setsCount: e.sets_count ?? 3, reps: e.reps ?? '', weight: e.weight ?? '',
        restSeconds: e.rest_seconds ?? null, notes: e.notes ?? '',
      })),
      logs: logs.filter((l) => String(l.workout_id) === String(w.id) && (scope !== 'period' || inPeriod(l.date)))
        .map((l) => ({ date: l.date, durationMinutes: l.duration_minutes ?? null, notes: l.notes ?? '' })),
    }));
  }

  if (wants('alarms')) {
    const rows = await db.query<any>('SELECT * FROM alarms ORDER BY time ASC');
    data.alarms = rows.map((a) => ({
      ref: String(a.id), label: a.label, time: String(a.time).slice(0, 5),
      weekdays: parseJsonArray(a.weekdays).length ? parseJsonArray(a.weekdays) : null,
      enabled: Number(a.enabled) === 1, vibrate: Number(a.vibrate) === 1, snoozeMinutes: a.snooze_minutes ?? 10,
    }));
  }

  if (wants('planBlocks')) {
    const rows = await db.query<any>('SELECT * FROM plan_blocks ORDER BY date ASC, start_time ASC');
    data.planBlocks = rows
      .filter((r) => scope !== 'period' || inPeriod(r.date))
      .filter((r) => scope !== 'academic' || String(r.kind) === 'assignment' || ['school', 'study'].includes(String(r.kind)))
      .map((r) => ({
        ref: String(r.id), date: r.date, startTime: String(r.start_time).slice(0, 5), endTime: String(r.end_time).slice(0, 5),
        title: r.title, kind: r.kind ?? 'custom', detail: r.detail ?? '', done: Number(r.done) === 1,
      }));
  }

  if (scope === 'all') {
    const rows = await db.query<any>('SELECT key, value FROM settings');
    data.settings = rows.map((r) => ({ key: r.key, value: r.value }));
  }

  // Remove listas vazias para um JSON mais limpo (mantém apenas o que está sendo exportado).
  for (const key of Object.keys(data)) {
    if (Array.isArray(data[key]) && (data[key] as unknown[]).length === 0) delete data[key];
  }
  return data;
}

export function buildEnvelope(data: Record<string, unknown[]>, scope: ExchangeScope, now: Date = new Date()): ExchangeEnvelope {
  return {
    format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, type: 'organization_data',
    exportedAt: now.toISOString(), source: EXCHANGE_SOURCE, scope, data,
  };
}

export async function exportExchange(opts: ExportOptions): Promise<ExchangeEnvelope> {
  const data = await buildExportData(opts);
  return buildEnvelope(data, opts.scope, opts.now ?? new Date());
}

export const SCOPE_LABEL: Record<ExchangeScope, string> = {
  all: 'Tudo', tasks: 'Somente tarefas', routines: 'Somente rotinas', habits: 'Somente hábitos',
  events: 'Somente compromissos', academic: 'Somente informações acadêmicas', period: 'Por período',
};

/* ------------------------------ CSV -------------------------------- */

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Gera um CSV (separado por ponto e vírgula, compatível com Excel pt-BR) com todos os registros exportados. */
export function datasetToCsv(data: Record<string, unknown[]>): string {
  const header = ['categoria', 'titulo', 'data', 'hora_inicio', 'hora_fim', 'prioridade', 'status', 'classificacao', 'detalhe'];
  const lines: string[] = [header.join(';')];
  const push = (row: unknown[]) => lines.push(row.map(csvEscape).join(';'));

  for (const t of (data.tasks as any[] ?? [])) push(['Tarefa', t.title, t.dueDate ?? '', t.dueTime ?? '', '', t.priority, t.status, t.category, [t.description, t.estimatedMinutes ? `${t.estimatedMinutes} min` : ''].filter(Boolean).join(' | ')]);
  for (const a of (data.assignments as any[] ?? [])) push(['Trabalho', a.title, a.dueDate ?? '', '', '', a.priority, a.status, a.subjectName ?? '', [a.description, ...(a.steps ?? []).map((s: any) => `${s.completed ? '[x]' : '[ ]'} ${s.title}`)].filter(Boolean).join(' | ')]);
  for (const e of (data.events as any[] ?? [])) push(['Evento', e.title, e.startDate ?? '', e.startTime ?? '', e.endTime ?? '', '', '', e.type, [e.location, e.description].filter(Boolean).join(' | ')]);
  for (const s of (data.subjects as any[] ?? [])) {
    push(['Disciplina', s.name, '', '', '', '', s.status ?? '', s.period ?? '', [s.teacherName, s.minGrade != null ? `média mín. ${s.minGrade}` : ''].filter(Boolean).join(' | ')]);
    for (const g of (s.grades ?? [])) push(['Nota', `${s.name}: ${g.name}`, g.date ?? '', '', '', '', '', g.type ?? '', g.score == null ? 'não avaliada' : `${g.score}/${g.maxScore}`]);
  }
  for (const h of (data.habits as any[] ?? [])) push(['Hábito', h.name, '', '', '', '', h.active ? 'ativo' : 'inativo', h.frequency, `${(h.logs ?? []).length} registro(s)`]);
  for (const r of (data.routines as any[] ?? [])) {
    for (const a of (r.activities ?? [])) push(['Rotina', `${r.title}: ${a.title}`, (r.daysOfWeek ?? []).join(','), a.startTime, a.endTime, '', r.active ? 'ativo' : 'inativo', a.kind, a.notes ?? '']);
  }
  for (const n of (data.notes as any[] ?? [])) push(['Anotação', n.title, '', '', '', '', n.pinned ? 'fixada' : '', n.category, n.content]);
  for (const w of (data.workouts as any[] ?? [])) {
    push(['Treino', w.name, '', '', '', '', w.active ? 'ativo' : 'inativo', w.weekday ?? '', (w.exercises ?? []).map((e: any) => e.name).join(', ')]);
    for (const l of (w.logs ?? [])) push(['Sessão de treino', w.name, l.date, '', '', '', '', l.durationMinutes ? `${l.durationMinutes} min` : '', l.notes ?? '']);
  }
  for (const a of (data.alarms as any[] ?? [])) push(['Alarme', a.label, '', a.time, '', '', a.enabled ? 'ativo' : 'desativado', 'alarme', (a.weekdays ?? []).join(',') || 'uma vez']);
  for (const b of (data.planBlocks as any[] ?? [])) push(['Plano', b.title, b.date, b.startTime, b.endTime, '', b.done ? 'concluído' : 'pendente', b.kind, b.detail ?? '']);
  for (const pr of (data.projects as any[] ?? [])) {
    push(['Projeto', pr.name, '', '', '', '', pr.status ?? '', 'projeto', [pr.objective, ...(pr.steps ?? []).map((s: any) => `${s.completed ? '[x]' : '[ ]'} ${s.title}`)].filter(Boolean).join(' | ')]);
  }
  for (const fb of (data.fixedBlocks as any[] ?? [])) push(['Bloqueio fixo', fb.title, '', fb.startTime, fb.endTime, '', fb.active === false ? 'inativo' : 'ativo', fb.kind, [(fb.weekdays ?? []).join(','), fb.location].filter(Boolean).join(' | ')]);
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/* ------------------------- prompt para ChatGPT --------------------- */

export const CHATGPT_SCHEMA_INSTRUCTIONS = `Você vai me ajudar a organizar minha rotina. Responda APENAS com um JSON válido (sem texto fora do JSON, sem comentários), no formato abaixo, pronto para eu importar no aplicativo "Central de Rotina".

FORMATO:
{
  "format": "central-rotina",
  "version": 1,
  "type": "organization_data",
  "data": {
    "tasks": [{ "title": "texto obrigatório", "description": "", "category": "school|study|home|personal|workout|other", "priority": "low|medium|high|urgent", "status": "pending|in_progress|completed|postponed|cancelled", "dueDate": "AAAA-MM-DD ou null", "dueTime": "HH:mm ou null", "estimatedMinutes": 30, "subtasks": [{ "title": "texto", "completed": false }] }],
    "routines": [{ "title": "texto obrigatório", "description": "", "daysOfWeek": [1,3,5], "activities": [{ "title": "texto obrigatório", "startTime": "HH:mm", "endTime": "HH:mm", "kind": "focus|study|meal|exercise|rest|custom", "notes": "" }] }],
    "events": [{ "title": "texto obrigatório", "type": "class|exam|assignment|appointment|workout|personal|other", "startDate": "AAAA-MM-DD", "startTime": "HH:mm ou null", "endTime": "HH:mm ou null", "location": "", "description": "" }],
    "habits": [{ "name": "texto obrigatório", "category": "personal", "frequency": "daily|weekly", "weekdays": [1,2,3,4,5] ou null, "time": "HH:mm ou null", "targetCount": 1 }],
    "assignments": [{ "title": "texto obrigatório", "subjectName": "nome da disciplina ou vazio", "dueDate": "AAAA-MM-DD ou null", "priority": "low|medium|high|urgent", "status": "not_started|in_progress|waiting|review|completed|delivered", "steps": [{ "title": "texto", "completed": false }] }],
    "subjects": [{ "name": "texto obrigatório", "teacherName": "", "minGrade": 6, "grades": [{ "name": "texto (ex.: Prova 1)", "score": 8.5 ou null, "maxScore": 10, "weight": 1, "unit": "1ª Unidade|2ª Unidade|3ª Unidade|" }] }],
    "notes": [{ "title": "texto obrigatório", "content": "", "tags": [] }],
    "workouts": [{ "name": "texto obrigatório", "weekday": 1, "exercises": [{ "name": "texto", "setsCount": 3, "reps": "10", "weight": "20kg" }] }],
    "projects": [{ "name": "texto obrigatório", "objective": "", "status": "active|paused|done", "steps": [{ "title": "texto", "completed": false }] }],
    "fixedBlocks": [{ "title": "texto obrigatório (ex.: Aulas no IFBA)", "kind": "class|commute|commitment|rest|unavailable|custom", "weekdays": [1,2,3,4,5], "startTime": "HH:mm", "endTime": "HH:mm", "location": "" }],
    "alarms": [{ "label": "texto obrigatório", "time": "HH:mm", "weekdays": [1,2,3,4,5], "enabled": true, "vibrate": true, "snoozeMinutes": 5 }]
  }
}

DATAS NO PADRÃO AAAA-MM-DD. HORÁRIOS NO PADRÃO HH:mm (24h). daysOfWeek/weekdays: 0=domingo, 1=segunda ... 6=sábado.

REGRAS IMPORTANTES:
- Responda em português do Brasil e use os nomes dos campos exatamente como no formato acima (camelCase, sem criar campos novos).
- Inclua apenas as listas que fazem sentido para o pedido. Não invente dados que eu não forneci; se algo estiver indefinido, use null ou omita o campo opcional.
- Preserve os dados atuais que eu enviei e que não têm relação com o pedido; não apague nada sem eu pedir.
- Evite duplicar: uma tarefa é identificada por title + dueDate; um evento por title + startDate + startTime; uma disciplina por name; um hábito por name; um trabalho por title + dueDate.
- Notas escolares no IFBA seguem o padrão SUAP: 3 unidades, normalmente 3 avaliações de 10,0 por unidade. Use "unit": "1ª Unidade", "2ª Unidade" ou "3ª Unidade" e "maxScore": 10. Se a nota ainda não existir, use "score": null (nunca 0 inventado).
- Provas e entregas com data podem ser listadas também em "events" (type "exam" ou "assignment"); trabalhos detalhados ficam em "assignments".
- Tarefas: dueDate sem dueTime quando o horário não importar; estimatedMinutes é um número inteiro em minutos (ex.: 30). Opcionais de planejamento: "preferredTime" (HH:mm), "availableDays" ([0-6]) e "flexibility" ("fixed" = só no horário preferido, "flexible" = o planejador escolhe).
- Compromissos semanais (aulas, transporte, igreja, treino) vão em "fixedBlocks" ou em "routines"; não crie eventos de uma única data para eles.
- Projetos vão em "projects", com etapas em "steps". Não invente prazos de projeto. Opcionais de planejamento: \"preferredTime\" (HH:mm), \"availableDays\" ([0-6]) e \"flexibility\" (\"fixed\" só no horário preferido, \"flexible\" para o planejador escolher).
- Compromissos semanais (aulas, transporte, igreja, treino) vão em \"fixedBlocks\" ou em \"routines\"; não crie eventos de uma única data para eles.
- Projetos vão em \"projects\" com etapas em \"steps\". Não invente prazos.
- Não use markdown, comentários, chaves extras ou texto fora do JSON.`;

export function buildChatGPTPrompt(dataset: Record<string, unknown[]>, request: string, scopeLabel: string): string {
  const context = { format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, type: 'organization_data', scopeLabel, data: dataset };
  return [
    CHATGPT_SCHEMA_INSTRUCTIONS,
    '',
    'MEUS DADOS ATUAIS (pode usar como referência e preservar o que já existe; não apague nada sem eu pedir):',
    '```json',
    JSON.stringify(context, null, 2),
    '```',
    '',
    request.trim() ? `MEU PEDIDO: ${request.trim()}` : 'MEU PEDIDO: Monte/ajuste minha organização com base nos dados acima e devolva o JSON completo e atualizado no formato indicado.',
    '',
    'LEMBRE: devolva SOMENTE o JSON final (dentro de um bloco ```json se precisar), com "format": "central-rotina" e "version": 1.',
  ].join('\n');
}

/* ----------------------------- download ---------------------------- */

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* tenta fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

export const todayForExport = todayISO;
