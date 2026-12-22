import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, ArrowUp, BellRing, BookHeart, BookOpen, BriefcaseBusiness, CalendarDays, Check, CircleAlert, Clock, CloudRain, CloudSun, Code2, Dumbbell,
  ChevronDown, ChevronRight, CircleHelp, Compass, Eye, EyeOff, Flame, FolderKanban, Gamepad2, HeartPulse, Joystick, Layers, ListChecks, Pencil, Plus, RotateCcw, Scissors, Sparkles, Target, TriangleAlert, Wallet,
} from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore, addDays } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useRoutineStore } from '@/stores/routineStore';
import { useProjectStore } from '@/stores/projectStore';
import { projectProgress } from '@/services/projects';
import { HOME_STYLES, parseHomeStyle, presetLayout, type HomeStyle } from '@/services/homeStyle';
import { GAME_RECORDS_KEY, parseGameRecords } from '@/services/miniGames';
import { getBackupAge, type BackupAge } from '@/services/backup';
import { useSettingsStore } from '@/stores/settingsStore';
import { listLeisure, listTransactions } from '@/services/life';
import { describeParsed, parseTaskText } from '@/services/assistant';
import { buildOrganizerBrief } from '@/services/organizer';
import { uiFeedback } from '@/services/sound';
import { SmartPlanCard } from '@/components/SmartPlanCard';
import { getDashboardTasks } from '@/services/priorities';
import { isAssignmentDone, isAssignmentOverdue } from '@/services/assignments';
import { buildAttentionItems, evaluateDayLoad, expandRoutineDay, type AttentionItem, type AttentionKind } from '@/services/routineEngine';
import { isScheduledOn } from '@/services/habits';
import { describeDayContext } from '@/services/dayContext';
import { fetchHolidays, fetchWeather, findHoliday, parseIntegrationSettings, weatherHeadline, type WeatherInfo } from '@/services/integrations';
import { areaStatusLabel, computeAreaBalance, type AreaStatus } from '@/services/balance';
import { cn, formatDateBR, todayISO, weekdayName } from '@/utils/date';
import { greetingLine, parseIdentity } from '@/services/identity';
import { IdentityCard } from '@/features/profile/IdentityCard';
import { UserAvatar } from '@/components/UserAvatar';
import { AvatarPicker } from '@/features/profile/AvatarPicker';
import { OrganizeRitual } from '@/features/dashboard/OrganizeRitual';
import { EmptyState, StatusMessage } from '@/components/ui';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { LIFE_MODE_LABEL, parseLifeMode, type LifeMode } from '@/utils/menuPrefs';
import { parseCustomization, serializeCustomization } from '@/services/customization';
import { categoryLabel } from '@/utils/labels';
import type { TaskWithSubtasks } from '@/types';

const CAPTURE_EXAMPLES = ['estudar matemática amanhã 15h', 'pagar boleto hoje', 'reunião sexta 10h'] as const;

const eventTypeLabel: Record<string, string> = {
  class: 'Aula', exam: 'Prova', assignment: 'Trabalho', appointment: 'Compromisso', workout: 'Treino', personal: 'Pessoal', other: 'Evento',
};

type DashWidgetId = 'habits' | 'quick' | 'attention' | 'resume' | 'focus' | 'balance' | 'plan' | 'timeline' | 'week' | 'deadlines';
const DASH_WIDGETS: Array<{ id: DashWidgetId; label: string; hint: string }> = [
  { id: 'attention', label: 'O que pede atenção', hint: 'Atrasos, prazos, conflitos e pendências' },
  { id: 'resume', label: 'Continuar de onde parou', hint: 'Tarefas em andamento, adiadas e projetos começados' },
  { id: 'habits', label: 'Hábitos de hoje', hint: 'Marcar hábitos sem sair do painel' },
  { id: 'focus', label: 'Prioridade de agora + captura', hint: 'Prioridade do momento e adicionar tarefa' },
  { id: 'plan', label: 'Plano sugerido do dia', hint: 'Blocos livres com bloqueios fixos respeitados' },
  { id: 'timeline', label: 'Agenda e rotina de hoje', hint: 'Linha do tempo e próximas prioridades' },
  { id: 'balance', label: 'Equilíbrio das áreas', hint: 'Estudo, projetos, treino, autocuidado e casa, onde você passou mais ou menos tempo' },
  { id: 'week', label: 'Próximos 7 dias', hint: 'Eventos, tarefas e entregas da semana, dia a dia' },
  { id: 'quick', label: 'Resumo do mês', hint: 'Projetos, saldo do mês e lazer' },
  { id: 'deadlines', label: 'Próximos prazos e atalhos', hint: 'Trabalhos, atalhos do modo e menu' },
];
const DASH_WIDGET_IDS = DASH_WIDGETS.map((w) => w.id);

function parseDashLayout(raw: string | undefined): { order: DashWidgetId[]; hidden: DashWidgetId[] } {
  try {
    const parsed = raw ? JSON.parse(raw) as { order?: unknown; hidden?: unknown } : {};
    const isId = (v: unknown): v is DashWidgetId => typeof v === 'string' && (DASH_WIDGET_IDS as string[]).includes(v);
    const orderRaw: DashWidgetId[] = Array.isArray(parsed.order) ? parsed.order.filter(isId) : [];
    const merged: DashWidgetId[] = [...new Set<DashWidgetId>([...orderRaw, ...DASH_WIDGET_IDS])];
    // Quem já tinha layout salvo recebe "Hábitos" logo depois da atenção,
    // em vez de no fim da página.
    const order: DashWidgetId[] = orderRaw.length > 0 && !orderRaw.includes('habits')
      ? (() => {
          const rest: DashWidgetId[] = merged.filter((id) => id !== 'habits');
          const at = rest.indexOf('attention');
          rest.splice(at >= 0 ? at + 1 : 0, 0, 'habits');
          return rest;
        })()
      : merged;
    // Widgets novos entram em posições úteis mesmo para quem já tinha layout salvo.
    if (orderRaw.length > 0) {
      if (!orderRaw.includes('resume')) {
        const at = order.indexOf('attention');
        order.splice(at >= 0 ? at + 1 : 0, 0, 'resume');
      }
      if (!orderRaw.includes('week')) {
        const at = order.indexOf('deadlines');
        order.splice(at >= 0 ? at : order.length, 0, 'week');
      }
    }
    const hidden = Array.isArray(parsed.hidden) ? [...new Set(parsed.hidden.filter(isId))] : [];
    return { order, hidden };
  } catch {
    return { order: [...DASH_WIDGET_IDS], hidden: [] };
  }
}

const balanceBadgeClass: Record<AreaStatus, string> = {
  ok: 'badge-ok',
  atencao: 'badge-warn',
  negligenciada: 'badge-warn',
  'sem-dados': 'badge-neutral',
};

const attentionIcon: Record<AttentionKind, typeof CircleAlert> = {
  conflict: TriangleAlert, overload: Flame, overdue: CircleAlert, deadline: Clock, assignment: BriefcaseBusiness,
  habit: HeartPulse, forgotten: ListChecks, routine_missed: CalendarDays, unscheduled: Compass,
};

function toMin(t: string | null): number {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function DashboardPage() {
  const tasks = useTaskStore((s) => s.tasks);
  const createTask = useTaskStore((s) => s.create);
  const updateTask = useTaskStore((s) => s.update);
  const toggleTask = useTaskStore((s) => s.toggle);

  const allEvents = useEventStore((s) => s.events);
  const loadEvents = useEventStore((s) => s.loadRange);
  const assignments = useAssignmentStore((s) => s.assignments);
  const loadAssignments = useAssignmentStore((s) => s.load);
  const habits = useHabitStore((s) => s.habits);
  const loadHabits = useHabitStore((s) => s.load);
  const toggleHabit = useHabitStore((s) => s.toggleDay);
  const routines = useRoutineStore((s) => s.routines);
  const routineLogs = useRoutineStore((s) => s.logs);
  const routineDate = useRoutineStore((s) => s.date);
  const loadRoutines = useRoutineStore((s) => s.load);
  const values = useSettingsStore((s) => s.values);
  const identity = parseIdentity(values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const lifeMode = parseLifeMode(values.life_mode);
  const modeTiles = lifeMode === 'letivo'
    ? [
        { to: '/estudos', icon: BookOpen, label: 'Estudos', hint: 'Notas por unidade e frequência' },
        { to: '/trabalhos', icon: BriefcaseBusiness, label: 'Trabalhos', hint: 'Entregas e etapas' },
        { to: '/tarefas', icon: ListChecks, label: 'Tarefas', hint: 'Prazos e prioridades' },
        { to: '/bloqueios', icon: CalendarDays, label: 'Bloqueios', hint: 'Aulas, ônibus e rotina fixa' },
        { to: '/financas', icon: Wallet, label: 'Finanças', hint: 'Gastos, orçamento e metas' },
        { to: '/diario', icon: BookHeart, label: 'Diário', hint: 'Como foi o dia' },
      ]
    : lifeMode === 'ferias'
      ? [
          { to: '/projetos', icon: FolderKanban, label: 'Projetos', hint: 'Transforme ideias em etapas' },
          { to: '/lazer', icon: Gamepad2, label: 'Lazer', hint: 'O que fazer quando estiver livre' },
          { to: '/financas', icon: Wallet, label: 'Finanças', hint: 'Gastos, orçamento e metas' },
          { to: '/desenvolvimento', icon: Code2, label: 'Desenvolvimento', hint: 'Trilhas, habilidades e horas' },
          { to: '/treinos', icon: Dumbbell, label: 'Treinos', hint: 'Sessões e evolução' },
          { to: '/glowup', icon: Scissors, label: 'Glow Up', hint: 'Cabelo, pele e autocuidado' },
        ]
      : [
          { to: '/estudos', icon: BookOpen, label: 'Estudos', hint: 'Notas, médias e frequência' },
          { to: '/projetos', icon: FolderKanban, label: 'Projetos', hint: 'Objetivos com etapas' },
          { to: '/financas', icon: Wallet, label: 'Finanças', hint: 'Gastos, orçamento e metas' },
          { to: '/desenvolvimento', icon: Code2, label: 'Desenvolvimento', hint: 'Trilhas e habilidades' },
          { to: '/lazer', icon: Gamepad2, label: 'Lazer', hint: 'Tempo livre sem tédio' },
          { to: '/diario', icon: BookHeart, label: 'Diário', hint: 'Como foi o dia' },
        ];

  const [now, setNow] = useState(new Date());
  // Evita mostrar o convite de primeiros passos antes das stores carregarem.
  const [booted, setBooted] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [ritualOpen, setRitualOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const dashLayout = useMemo(() => parseDashLayout(values.dash_layout), [values.dash_layout]);
  const homeStyle = parseHomeStyle(values.home_style);
  const gameRecords = useMemo(() => parseGameRecords(values[GAME_RECORDS_KEY]), [values]);
  const saveLayout = (next: { order: DashWidgetId[]; hidden: DashWidgetId[] }) => {
    void setSetting('dash_layout', JSON.stringify(next));
    // Mantém o painel ativo da Personalizar em sincronia com a edição rápida do Dashboard.
    const current = parseCustomization(values.customization, values);
    const panels = current.panels.map((p) => (p.id === current.activePanelId ? { ...p, order: [...next.order], hidden: [...next.hidden] } : p));
    void setSetting('customization', serializeCustomization({ ...current, panels }));
  };
  const applyHomeStyle = (style: HomeStyle) => {
    const preset = presetLayout(style);
    void setSetting('home_style', style);
    saveLayout({ order: preset.order as DashWidgetId[], hidden: preset.hidden as DashWidgetId[] });
  };
  const toggleWidget = (id: DashWidgetId) => {
    const hidden = dashLayout.hidden.includes(id) ? dashLayout.hidden.filter((h) => h !== id) : [...dashLayout.hidden, id];
    saveLayout({ order: dashLayout.order, hidden });
  };
  const moveWidget = (id: DashWidgetId, dir: -1 | 1) => {
    const idx = dashLayout.order.indexOf(id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= dashLayout.order.length) return;
    const order = [...dashLayout.order];
    [order[idx], order[swap]] = [order[swap]!, order[idx]!];
    saveLayout({ order, hidden: dashLayout.hidden });
  };
  const widgetStyle = (id: DashWidgetId): React.CSSProperties => ({ order: 2 + dashLayout.order.indexOf(id) });
  const widgetVisible = (id: DashWidgetId) => !dashLayout.hidden.includes(id);
  const [quickTitle, setQuickTitle] = useState('');
  const captureInputRef = useRef<HTMLInputElement>(null);
  const [savingQuick, setSavingQuick] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [habitBusy, setHabitBusy] = useState<string | null>(null);
  const save = useSaveStatus();
  const projects = useProjectStore((s) => s.projects);
  const loadProjects = useProjectStore((s) => s.load);
  const [finMonth, setFinMonth] = useState<{ income: number; expense: number }>({ income: 0, expense: 0 });
  const [leisureWishlist, setLeisureWishlist] = useState(0);
  const [backupAge, setBackupAge] = useState<BackupAge | null>(null);

  useEffect(() => { void getBackupAge().then(setBackupAge).catch(() => undefined); }, []);

  // Atalho de teclado para focar a captura rápida da página (tecla C), sem
  // atrapalhar quem está digitando. Ctrl+K continua sendo a paleta de comandos.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'c') return;
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (typing) return;
      const el = captureInputRef.current;
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ block: 'center' });
      el.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const month = todayISO().slice(0, 7);
    void (async () => {
      try {
        const [txs, leisure] = await Promise.all([listTransactions(), listLeisure()]);
        let inc = 0, exp = 0;
        for (const t of txs) {
          if (!t.date.startsWith(month)) continue;
          if (t.type === 'income') inc += t.amount; else exp += t.amount;
        }
        setFinMonth({ income: inc, expense: exp });
        setLeisureWishlist(leisure.filter((l) => l.status === 'wishlist').length);
      } catch { /* resumo opcional não bloqueia o painel */ }
    })();
    if (useProjectStore.getState().projects.length === 0) void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setBooted(true), 900);
    return () => window.clearTimeout(t);
  }, []);

  const today = todayISO();

  useEffect(() => {
    void loadEvents(today, addDays(today, 6));
    void loadAssignments();
    void loadHabits();
    void loadRoutines(today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, loadEvents, loadAssignments, loadHabits, loadRoutines]);

  const dashboard = useMemo(() => getDashboardTasks(tasks, today), [tasks, today]);
  const integrations = useMemo(() => parseIntegrationSettings(values), [values]);
  const [holidayName, setHolidayName] = useState<string | null>(null);
  const [weatherNow, setWeatherNow] = useState<WeatherInfo | null>(null);

  useEffect(() => {
    if (!integrations.holidays) { setHolidayName(null); return; }
    let alive = true;
    void fetchHolidays(Number(today.slice(0, 4)))
      .then((list) => { if (alive) setHolidayName(findHoliday(list, today)?.name ?? null); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [integrations.holidays, today]);

  useEffect(() => {
    if (!integrations.weather) { setWeatherNow(null); return; }
    let alive = true;
    void fetchWeather(integrations)
      .then((info) => { if (alive) setWeatherNow(info); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [integrations.weather, integrations.lat, integrations.lon]);

  const holidayForDay = lifeMode === 'letivo' ? holidayName : null;
  const dayContext = useMemo(
    () => describeDayContext({ date: today, lifeMode, holidayName: holidayForDay }),
    [today, lifeMode, holidayForDay],
  );
  const weatherLine = useMemo(() => weatherHeadline(weatherNow), [weatherNow]);
  const todaysLogs = routineDate === today ? routineLogs : [];
  const dayLoad = useMemo(
    () => evaluateDayLoad({ date: today, routines, routineLogs: todaysLogs, events: allEvents, dayStart: values.day_start || '06:00', sleepTime: values.sleep_time || '22:30' }),
    [today, routines, todaysLogs, allEvents, values.day_start, values.sleep_time],
  );
  const attention = useMemo(
    () => buildAttentionItems({
      today, now, tasks, assignments, events: allEvents, habits, routines, routineLogs: todaysLogs,
      dayStart: values.day_start || '06:00', sleepTime: values.sleep_time || '22:30',
    }),
    [today, now, tasks, assignments, allEvents, habits, routines, todaysLogs, values.day_start, values.sleep_time],
  );

  const balance = useMemo(
    () => computeAreaBalance({ today, tasks, habits, assignments, projects, routines, routineLogs: todaysLogs }),
    [today, tasks, habits, assignments, projects, routines, todaysLogs],
  );

  const todayEvents = useMemo(
    () => allEvents.filter((e) => e.startDate === today).sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99')),
    [allEvents, today],
  );
  const occurrences = useMemo(() => expandRoutineDay(routines, today, todaysLogs), [routines, today, todaysLogs]);

  const timeline = useMemo(() => {
    const entries: Array<{ key: string; start: number; end: number; title: string; subtitle: string; tone: 'routine' | 'event'; status?: string }> = [];
    for (const o of occurrences) {
      entries.push({
        key: `r:${o.activity.id}`, start: o.effectiveStartMin, end: o.effectiveEndMin, title: o.activity.title,
        subtitle: `${o.routine.title} · ${fmtMin(o.effectiveStartMin)}–${fmtMin(o.effectiveEndMin)}`, tone: 'routine', status: o.log?.status,
      });
    }
    for (const ev of todayEvents) {
      const start = ev.startTime ? toMin(ev.startTime) : 24 * 60;
      entries.push({
        key: `e:${ev.id}`, start, end: ev.endTime ? toMin(ev.endTime) : start + 60, title: ev.title,
        subtitle: `${eventTypeLabel[ev.type] ?? 'Evento'}${ev.location ? ` · ${ev.location}` : ''}${ev.startTime ? ` · ${ev.startTime.slice(0, 5)}${ev.endTime ? `–${ev.endTime.slice(0, 5)}` : ''}` : ' · dia inteiro'}`,
        tone: 'event',
      });
    }
    return entries.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
  }, [occurrences, todayEvents]);

  const pendingAssignments = useMemo(
    () => assignments.filter((a) => !isAssignmentDone(a)).sort((a, b) => {
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return a.dueDate ? -1 : b.dueDate ? 1 : 0;
    }),
    [assignments],
  );

  const isFresh = booted && tasks.length === 0 && habits.length === 0 && routines.length === 0 && projects.length === 0;

  /** Próximo passo recomendado: um só, com motivo real. Nada é alterado. */
  const nextStep = useMemo(() => {
    const overdue = dashboard.overdue[0];
    if (overdue) {
      return {
        title: overdue.title,
        why: overdue.dueDate ? `Atrasada desde ${formatDateBR(overdue.dueDate)}. Concluir ou reagendar hoje tira isso da frente.` : 'Ficou para trás. Concluir ou reagendar hoje.',
        to: '/tarefas',
        tone: 'danger' as const,
        kind: 'Tarefa atrasada',
        meta: [overdue.dueTime ? `até ${overdue.dueTime.slice(0, 5)}` : '', overdue.estimatedMinutes ? `~${overdue.estimatedMinutes} min` : ''].filter(Boolean),
        priority: overdue.priority,
        task: overdue,
      };
    }
    const timed = dashboard.todayTasks
      .filter((task) => task.dueTime)
      .sort((a, b) => (a.dueTime ?? '').localeCompare(b.dueTime ?? ''))[0];
    if (timed) {
      return {
        title: timed.title,
        why: `Marcada para hoje às ${timed.dueTime?.slice(0, 5)}.${timed.estimatedMinutes ? ` Cerca de ${timed.estimatedMinutes} min.` : ''}`,
        to: '/tarefas',
        tone: 'warn' as const,
        kind: 'Tarefa de hoje',
        meta: [`hoje às ${timed.dueTime?.slice(0, 5)}`, timed.estimatedMinutes ? `~${timed.estimatedMinutes} min` : ''].filter(Boolean),
        priority: timed.priority,
        task: timed,
      };
    }
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const nextEvent = todayEvents.find((event) => event.startTime && toMin(event.startTime) >= nowMin);
    if (nextEvent) {
      const startMin = toMin(nextEvent.startTime ?? '');
      const endMin = nextEvent.endTime ? toMin(nextEvent.endTime) : null;
      const minutes = endMin && endMin > startMin ? endMin - startMin : null;
      return {
        title: nextEvent.title,
        why: `Compromisso às ${nextEvent.startTime?.slice(0, 5)}${nextEvent.location ? `, em ${nextEvent.location}` : ''}.`,
        to: '/agenda',
        tone: 'info' as const,
        kind: 'Compromisso',
        meta: [nextEvent.startTime ? `às ${nextEvent.startTime.slice(0, 5)}` : '', minutes ? `~${minutes} min` : ''].filter(Boolean),
        priority: undefined as string | undefined,
        task: undefined as TaskWithSubtasks | undefined,
      };
    }
    const soon = assignments
      .filter((item) => !isAssignmentDone(item) && item.dueDate && item.dueDate >= today && item.dueDate <= addDays(today, 3))
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))[0];
    if (soon) {
      return {
        title: soon.title,
        why: `Entrega em ${formatDateBR(soon.dueDate!)}. Vale começar pela próxima etapa.`,
        to: '/trabalhos',
        tone: 'warn' as const,
        kind: 'Entrega próxima',
        meta: [`prazo ${formatDateBR(soon.dueDate!)}`, soon.priority === 'urgent' ? 'urgente' : soon.priority === 'high' ? 'prioridade alta' : ''].filter(Boolean),
        priority: soon.priority,
        task: undefined as TaskWithSubtasks | undefined,
      };
    }
    const pendingHabit = habits.filter((habit) => habit.active && isScheduledOn(habit, today))
      .find((habit) => !habit.logs.some((log) => log.completed && log.date === today));
    if (pendingHabit) {
      return {
        title: pendingHabit.name,
        why: 'Hábito programado para hoje e ainda não marcado.',
        to: '/habitos',
        tone: 'ok' as const,
        kind: 'Hábito de hoje',
        meta: ['pendente hoje'],
        priority: undefined as string | undefined,
        task: undefined as TaskWithSubtasks | undefined,
      };
    }
    const important = dashboard.priorities[0];
    if (important) {
      return {
        title: important.title,
        why: `Prioridade ${important.priority === 'urgent' ? 'urgente' : important.priority === 'high' ? 'alta' : 'do momento'}${important.dueDate ? `, prazo ${formatDateBR(important.dueDate)}` : ', sem prazo definido'}.`,
        to: '/tarefas',
        tone: 'info' as const,
        kind: 'Prioridade',
        meta: [important.dueTime ? `às ${important.dueTime.slice(0, 5)}` : '', important.estimatedMinutes ? `~${important.estimatedMinutes} min` : ''].filter(Boolean),
        priority: important.priority,
        task: important,
      };
    }
    return null;
  }, [dashboard, todayEvents, assignments, habits, now, today]);

  /** Retomar: o que já começou e ficou no meio do caminho. Nada é alterado. */
  const resumeItems = useMemo(() => {
    const openTasks = tasks
      .filter((task) => task.status === 'in_progress' || (task.status === 'postponed' && task.dueDate && task.dueDate <= today))
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
      .slice(0, 3)
      .map((task) => ({
        key: `t:${task.id}`,
        title: task.title,
        detail: task.status === 'in_progress'
          ? `Em andamento${task.dueDate ? ` · prazo ${formatDateBR(task.dueDate)}` : ''}`
          : `Adiada${task.dueDate ? ` · era para ${formatDateBR(task.dueDate)}` : ''}`,
        to: '/tarefas',
      }));
    const startedProjects = projects
      .filter((project) => project.status === 'active')
      .map((project) => ({ project, progress: projectProgress(project) }))
      .filter(({ progress }) => progress.total > 0 && progress.done > 0 && progress.done < progress.total)
      .sort((a, b) => (b.project.updatedAt ?? '').localeCompare(a.project.updatedAt ?? ''))
      .slice(0, 2)
      .map(({ project, progress }) => ({
        key: `p:${project.id}`,
        title: project.name,
        detail: `Projeto em andamento · ${progress.done}/${progress.total} etapas (${progress.pct}%)`,
        to: '/projetos',
      }));
    return [...openTasks, ...startedProjects].slice(0, 4);
  }, [tasks, projects, today]);

  /** Próximos 7 dias: só o que existe de verdade em eventos, tarefas e entregas. */
  const weekAhead = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, index) => addDays(today, index));
    return days.map((date) => {
      const events = allEvents
        .filter((event) => event.startDate === date)
        .map((event) => event.title);
      const dueTasks = tasks
        .filter((task) => task.dueDate === date && task.status !== 'completed' && task.status !== 'cancelled')
        .map((task) => task.title);
      const dueAssignments = assignments
        .filter((item) => item.dueDate === date && !isAssignmentDone(item))
        .map((item) => item.title);
      const items = [...events, ...dueTasks, ...dueAssignments];
      return { date, items, count: items.length, isToday: date === today };
    });
  }, [allEvents, tasks, assignments, today]);

  /** Dias desde a visita anterior (para reconhecer quem ficou fora). */
  const daysAway = useMemo(() => {
    const previous = values.last_seen_prev;
    if (!previous) return 0;
    const a = new Date(`${previous}T00:00:00`).getTime();
    const b = new Date(`${today}T00:00:00`).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
    return Math.round((b - a) / 86_400_000);
  }, [values.last_seen_prev, today]);
  const showReturning = daysAway >= 3 && values.returning_ack !== today && !isFresh;
  const todayHabits = useMemo(() => habits.filter((h) => h.active && isScheduledOn(h, today)), [habits, today]);
  const doneHabits = todayHabits.filter((h) => h.logs.some((l) => l.date === today && l.completed)).length;

  /** Frase de contexto do topo: só números que existem. */
  const daySummary = useMemo(() => {
    const parts: string[] = [];
    if (dashboard.totalTodayCount > 0) parts.push(`${dashboard.totalTodayCount} ${dashboard.totalTodayCount === 1 ? 'tarefa' : 'tarefas'}`);
    if (todayEvents.length > 0) parts.push(`${todayEvents.length} ${todayEvents.length === 1 ? 'compromisso' : 'compromissos'}`);
    if (todayHabits.length > 0) parts.push(`${todayHabits.length} ${todayHabits.length === 1 ? 'hábito' : 'hábitos'}`);
    if (parts.length === 0) return 'Nada marcado para hoje. Se quiser, adiante algo da semana.';
    const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
    const overdue = dashboard.overdue.length > 0
      ? ` ${dashboard.overdue.length} ${dashboard.overdue.length === 1 ? 'tarefa atrasada pede' : 'tarefas atrasadas pedem'} atenção.`
      : '';
    return `Hoje: ${list}.${overdue}`;
  }, [dashboard, todayEvents.length, todayHabits.length]);


  const focus = dashboard.priorities[0] ?? null;
  const otherPriorities = dashboard.priorities.slice(1, 4);
  const completionPct = dashboard.totalTodayCount > 0 ? Math.round((dashboard.completedTodayCount / dashboard.totalTodayCount) * 100) : 0;
  const greeting = greetingLine(identity, now);
  const dateLabel = `${capitalize(weekdayName(now))}, ${now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}`;
  const timeLabel = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nowMin = toMin(timeLabel.replace(':', ':'));
  const nextEntry = timeline.find((e) => e.end > nowMin && e.start >= nowMin) ?? null;
  const nowEntry = timeline.find((e) => e.start <= nowMin && e.end > nowMin) ?? null;
  const loadLabel = { free: 'Dia tranquilo', balanced: 'Equilibrado', busy: 'Dia cheio', overloaded: 'Sobrecarga' }[dayLoad.level];
  // Agenda mostra o dia inteiro; Minimal fica no essencial; Painel é resumo.
  const timelineLimit = homeStyle === 'agenda' ? 8 : homeStyle === 'minimal' ? 6 : 4;

  const submitQuick = async () => {
    const raw = quickTitle.trim();
    if (!raw) return;
    const parsed = parseTaskText(raw, today);
    setSavingQuick(true);
    try {
      await createTask({
        title: parsed.title,
        dueDate: parsed.dueDate ?? today,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        category: parsed.category,
        estimatedMinutes: parsed.estimatedMinutes,
        status: 'pending',
      });
      const when = describeParsed(parsed, today);
      setQuickTitle('');
      uiFeedback('capture', useSettingsStore.getState().values);
      save.show(when ? `“${parsed.title}”, ${when}.` : 'Tarefa adicionada em Tarefas.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível adicionar a tarefa. Tente de novo.');
    } finally {
      setSavingQuick(false);
    }
  };

  const completeNextTask = async () => {
    const task = nextStep?.task;
    if (!task) return;
    setBusyAction(true);
    try {
      await toggleTask(task.id);
      uiFeedback('success', useSettingsStore.getState().values);
      save.show(`“${task.title}” concluída.`, 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível concluir agora.');
    } finally {
      setBusyAction(false);
    }
  };

  const postponeNextTask = async () => {
    const task = nextStep?.task;
    if (!task) return;
    setBusyAction(true);
    try {
      await updateTask(task.id, {
        title: task.title, description: task.description, dueDate: addDays(today, 1), dueTime: task.dueTime,
        priority: task.priority, category: task.category, status: 'pending',
        repeatRule: task.repeatRule, repeatDays: null, reminderMinutes: task.reminderMinutes,
      });
      uiFeedback('success', useSettingsStore.getState().values);
      save.show(`“${task.title}” adiada para amanhã.`, 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível adiar agora.');
    } finally {
      setBusyAction(false);
    }
  };

  const postponeFocus = async () => {
    if (!focus) return;
    setBusyAction(true);
    try {
      await updateTask(focus.id, {
        title: focus.title, description: focus.description, dueDate: addDays(today, 1), dueTime: focus.dueTime,
        priority: focus.priority, category: focus.category, status: 'pending',
        repeatRule: focus.repeatRule, repeatDays: null, reminderMinutes: focus.reminderMinutes,
      });
    } finally {
      setBusyAction(false);
    }
  };

  const markHabit = async (habitId: string) => {
    const before = habits.find((h) => h.id === habitId)?.logs.some((l) => l.completed && l.date === today) ?? false;
    setHabitBusy(habitId);
    try {
      await toggleHabit(habitId, today);
      if (!before) uiFeedback('success', useSettingsStore.getState().values);
    } finally { setHabitBusy(null); }
  };

  /** Sugestões do organizador local (só leitura; agir é sempre pelo assistente ou pela tela). */
  const organizer = useMemo(() => buildOrganizerBrief({
    tasks, events: allEvents, subjects: [], assignments, habits, notes: [], projects,
    finance: [], goals: [], tracks: [], skills: [], leisure: [], journal: [], today,
  }), [tasks, allEvents, assignments, habits, projects, today]);

  const askAssistant = (text: string) => {
    window.dispatchEvent(new CustomEvent('assistant:ask', { detail: text }));
  };

  return (
    <div className="flex flex-col gap-4 md:gap-5" data-home={homeStyle}>
      {/* ------------------------------ Cabeçalho do dia ---------------------- */}
      <header className="dash-masthead">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="dash-overline">{dateLabel} · {timeLabel}</p>
            <h1 className="dash-greeting">{greeting}</h1>
            {identity.tagline && (
              <p className="dash-tagline hide-in-discreet mt-1.5 hidden text-[13px] text-[var(--text-soft)] sm:block">
                “{identity.tagline}”
              </p>
            )}
            <p className="dash-context">{daySummary}</p>
          </div>

          <button
            type="button"
            className="shrink-0 rounded-[13px] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            title="Trocar foto ou ícone do perfil"
            aria-label="Trocar foto ou ícone do perfil"
            onClick={() => setAvatarOpen(true)}
          >
            <UserAvatar size={44} neutral alt="" />
          </button>
        </div>

        <div className="dash-now-line">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
            {nowEntry ? (
              <>
                <span className="font-semibold text-[var(--text)]">Agora</span>
                <span className="truncate">{nowEntry.title}, até {fmtMin(nowEntry.end)}</span>
              </>
            ) : nextEntry ? (
              <>
                <span className="font-semibold text-[var(--text)]">Depois</span>
                <span className="truncate">{nextEntry.title}, às {fmtMin(nextEntry.start)}</span>
              </>
            ) : (
              <span>Nenhum bloco em andamento</span>
            )}
          </span>

          <span className="dash-meta-dot" aria-hidden="true" />
          <span>{dayContext.label}</span>

          {weatherLine && (
            <>
              <span className="dash-meta-dot" aria-hidden="true" />
              <span className="hide-in-discreet inline-flex items-center gap-1.5" title="Open-Meteo, atualizado a cada hora">
                {weatherNow?.rainAt
                  ? <CloudRain className="h-3.5 w-3.5 text-[var(--info)]" aria-hidden="true" />
                  : <CloudSun className="h-3.5 w-3.5 text-[var(--warn)]" aria-hidden="true" />}
                {weatherLine}
              </span>
            </>
          )}

          {dashboard.overdue.length > 0 && (
            <>
              <span className="dash-meta-dot" aria-hidden="true" />
              <Link to="/tarefas" className="inline-flex items-center gap-1.5 font-medium text-[var(--danger)] hover:underline">
                <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {dashboard.overdue.length} atrasada{dashboard.overdue.length === 1 ? '' : 's'}
              </Link>
            </>
          )}

          <span className="ml-auto inline-flex items-center gap-2">
            <span
              className="dash-progressbar"
              role="img"
              aria-label={`${completionPct}% das tarefas de hoje concluídas`}
            >
              <span style={{ width: `${completionPct}%` }} />
            </span>
            <span className="shrink-0 text-[11.5px] font-medium tabular text-[var(--text-muted)]">
              {dashboard.completedTodayCount}/{dashboard.totalTodayCount} hoje
            </span>
          </span>
        </div>

        <div className="dash-actions">
          <Link to="/tarefas" className="btn-primary !min-h-10 text-[13px]">
            <ListChecks className="h-4 w-4" aria-hidden="true" /> Ver tarefas
          </Link>
          <Link to="/planejamento" className="btn-secondary !min-h-10 text-[13px]">
            <CalendarDays className="h-4 w-4" aria-hidden="true" /> Planejar o dia
          </Link>
          <button
            type="button"
            className="btn-secondary !min-h-10 text-[13px]"
            onClick={() => askAssistant('Organizar meu dia')}
            aria-label="Abrir o assistente"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Assistente
          </button>
          <button
            type="button"
            className="btn-ghost !min-h-10 text-[13px]"
            onClick={() => window.dispatchEvent(new CustomEvent('quick-add:open'))}
            aria-keyshortcuts="N"
            title="Captura rápida (tecla N)"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Capturar
          </button>
          <span className="ml-auto hidden text-[11.5px] text-[var(--text-soft)] sm:inline">{loadLabel}</span>
          <button
            type="button"
            className="icon-btn !h-10 !w-10"
            aria-expanded={customizing}
            aria-controls="dashboard-customize"
            aria-label={customizing ? 'Concluir personalização' : 'Personalizar painel'}
            title={customizing ? 'Concluir personalização' : 'Personalizar painel'}
            onClick={() => setCustomizing((v) => !v)}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* ------------------------------ Captura rápida ------------------------ */}
      {!isFresh && (
        <section className="dash-capture" aria-label="Captura rápida">
          <form className="dash-capture-row" onSubmit={(e) => { e.preventDefault(); void submitQuick(); }}>
            <span className="dash-capture-icon" aria-hidden="true"><Sparkles className="h-4 w-4" /></span>
            <input
              ref={captureInputRef}
              className="input dash-capture-input"
              placeholder="O que você quer lembrar? Ex.: estudar matemática amanhã 15h, pagar boleto hoje, reunião sexta 10h…"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              aria-label="Captura rápida: descreva a tarefa"
              aria-describedby="dash-capture-hint"
              aria-keyshortcuts="C"
              maxLength={120}
              autoComplete="off"
            />
            <button
              type="submit"
              className="btn-primary shrink-0 !min-h-11 px-4 text-[13px]"
              disabled={savingQuick || !quickTitle.trim()}
              aria-label="Adicionar à lista de tarefas"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {savingQuick ? 'Salvando…' : 'Adicionar'}
            </button>
          </form>
          <div id="dash-capture-hint" className="dash-capture-meta">
            {quickTitle.trim() ? (
              <p className="dash-capture-preview" aria-live="polite">
                <span className="font-semibold text-[var(--text)]">Prévia:</span>{' '}
                {describeParsed(parseTaskText(quickTitle, today), today) || 'a tarefa será adicionada para hoje.'}
              </p>
            ) : (
              <p className="dash-capture-preview">Escreva do seu jeito: eu separo título, dia, hora, duração e prioridade. A tecla <kbd>C</kbd> foca este campo; <kbd>Ctrl</kbd>+<kbd>K</kbd> abre a paleta de comandos.</p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {CAPTURE_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  className="chip !min-h-7 !px-2.5 !text-[11px]"
                  onClick={() => { setQuickTitle(example); captureInputRef.current?.focus(); }}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
          <StatusMessage className="mt-2" message={save.message} tone={save.tone} />
        </section>
      )}

      {showReturning && (
        <section aria-label="Bem-vindo de volta" className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">Bem-vindo de volta</p>
              <p className="mt-1 text-[13.5px] font-medium">Faz {daysAway} dias desde a última visita.</p>
              <p className="mt-0.5 text-[12px] leading-5 text-[var(--text-muted)]">
                {dashboard.overdue.length > 0
                  ? `${dashboard.overdue.length} tarefa(s) ficaram atrasadas e ${dashboard.todayTasks.length} são de hoje. Nada foi apagado.`
                  : 'Nada foi apagado. Se quiser, comece pelo que é de hoje.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link to="/revisao" className="btn-secondary !min-h-9 !px-3 !text-xs">Revisar o dia</Link>
              <button className="btn-ghost !min-h-9 !px-3 !text-xs" onClick={() => void setSetting('returning_ack', today)}>Dispensar</button>
            </div>
          </div>
        </section>
      )}

      {!identity.onboarded && <IdentityCard variant="prompt" />}

      {backupAge?.stale && !isFresh && (
        <section aria-label="Situação do backup" className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-[var(--warn)]">
              <TriangleAlert className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium">Seus dados só existem neste aparelho</p>
              <p className="mt-0.5 text-[11.5px] leading-5 text-[var(--text-muted)]">{backupAge.label}</p>
            </div>
          </div>
          <Link to="/dados" className="btn-secondary !min-h-9 shrink-0 !px-3 text-xs">Exportar backup</Link>
        </section>
      )}

      {nextStep && !isFresh && (
        <section className="dash-next" data-tone={nextStep.tone} aria-label="Próxima atividade recomendada">
          <div className="dash-next-main">
            <div className="min-w-0">
              <p className="dash-overline inline-flex items-center gap-1.5">
                <span className="dash-next-dot" aria-hidden="true" />
                Próxima atividade · {nextStep.kind}
              </p>
              <h2 className="dash-next-title">{nextStep.title}</h2>
              {nextStep.meta.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {nextStep.meta.map((item) => (
                    <span key={item} className="badge badge-neutral">{item}</span>
                  ))}
                  {nextStep.priority === 'urgent' && <span className="badge badge-danger">Urgente</span>}
                  {nextStep.priority === 'high' && <span className="badge badge-warn">Prioridade alta</span>}
                </div>
              )}
              <p className="dash-next-reason">{nextStep.why}</p>
            </div>
            <span className="dash-next-arrow" aria-hidden="true"><ArrowRight className="h-5 w-5" /></span>
          </div>
          <div className="dash-next-actions">
            {nextStep.task ? (
              <>
                <button type="button" className="btn-primary !min-h-10 shrink-0 !px-4 !text-[13px]" disabled={busyAction} onClick={() => void completeNextTask()}>
                  <Check className="h-4 w-4" aria-hidden="true" /> Concluir
                </button>
                <button type="button" className="btn-secondary !min-h-10 !px-3 !text-xs" disabled={busyAction} onClick={() => void postponeNextTask()}>
                  Adiar para amanhã
                </button>
                <Link to={nextStep.to} className="btn-ghost !min-h-10 !px-3 !text-xs">
                  Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <Link to={nextStep.to} className="btn-primary !min-h-10 shrink-0 !px-4 !text-[13px]">
                {nextStep.kind === 'Compromisso' ? 'Ver na agenda' : nextStep.kind === 'Hábito de hoje' ? 'Registrar hábito' : nextStep.kind === 'Entrega próxima' ? 'Abrir trabalho' : 'Abrir e resolver'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            {nextStep.kind === 'Compromisso' && !nextStep.task && (
              <button type="button" className="btn-secondary !min-h-10 !px-3 !text-xs" onClick={() => askAssistant(`o que tenho hoje`)}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Perguntar ao assistente
              </button>
            )}
            {nextStep.kind === 'Tarefa atrasada' && !nextStep.task && (
              <button type="button" className="btn-secondary !min-h-10 !px-3 !text-xs" onClick={() => askAssistant(`organizar meu dia`)}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Como resolver
              </button>
            )}
          </div>
        </section>
      )}

      {!isFresh && organizer.suggestions.length > 0 && (
        <section className="organize-card" aria-label="Organizador do dia">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="dash-overline">Organizador do dia</p>
              <p className="mt-1 text-[13px] font-medium leading-5">{organizer.headline}</p>
              <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">
                Sugestões calculadas com os seus dados daqui. Nada muda sem você confirmar.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary !min-h-9 shrink-0 !px-3 !text-xs"
              onClick={() => askAssistant('Organizar meu dia')}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" /> Pedir ao assistente
            </button>
          </div>
          <ul className="organize-list mt-3">
            {organizer.suggestions.slice(0, 3).map((item) => (
              <li key={item.id} className="organize-item" data-tone={item.tone}>
                <span className="organize-dot" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium">{item.title}</p>
                  <p className="text-[11.5px] leading-4 text-[var(--text-muted)]">{item.reason}</p>
                </div>
                {item.ask ? (
                  <button
                    type="button"
                    className="chip !min-h-7 shrink-0 !px-2.5 !text-[11px]"
                    onClick={() => askAssistant(item.ask!)}
                    aria-label={`Pedir ao assistente: ${item.ask}`}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" /> Pedir
                  </button>
                ) : (
                  <Link to={item.to} className="shrink-0 text-[11.5px] font-medium text-[var(--accent)] hover:underline">
                    Abrir
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isFresh && (
        <section aria-label="Primeiros passos" className="dash-welcome">
          <div className="dash-welcome-copy">
            <p className="dash-welcome-kicker">Um começo simples</p>
            <h2>Seu dia não precisa estar todo planejado.</h2>
            <p>Comece com uma coisa que você quer lembrar. O resto pode entrar aos poucos, no seu ritmo.</p>
          </div>
          <div className="dash-welcome-actions">
            <button type="button" className="btn-primary" onClick={() => window.dispatchEvent(new CustomEvent('quick-add:open'))}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Adicionar uma tarefa
            </button>
            <Link to="/boas-vindas" className="btn-secondary">Conhecer o app</Link>
          </div>
          <div className="dash-welcome-options">
            <Link to="/agenda"><CalendarDays className="h-4 w-4" aria-hidden="true" /><span><strong>Ver minha agenda</strong><small>Aulas e compromissos</small></span><ChevronRight className="ml-auto h-4 w-4" aria-hidden="true" /></Link>
            <Link to="/dados"><Layers className="h-4 w-4" aria-hidden="true" /><span><strong>Usar uma rotina pronta</strong><small>Prévia antes de adicionar</small></span><ChevronRight className="ml-auto h-4 w-4" aria-hidden="true" /></Link>
            <Link to="/ajuda"><CircleHelp className="h-4 w-4" aria-hidden="true" /><span><strong>Ver como funciona</strong><small>Dicas dentro do app</small></span><ChevronRight className="ml-auto h-4 w-4" aria-hidden="true" /></Link>
          </div>
        </section>
      )}

      {customizing && (
        <section id="dashboard-customize" className="card space-y-3 p-4 md:p-5" aria-label="Personalizar widgets do painel">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="section-title">Personalizar painel</p>
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                Mostre, oculte e reordene as seções. Plano, equilíbrio, visão rápida e prazos ficam em “Ver mais do seu dia”. Salvo neste aparelho.
              </p>
            </div>
            <button type="button" className="btn-ghost !min-h-8 text-xs" onClick={() => saveLayout({ order: [...DASH_WIDGET_IDS], hidden: [] })}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restaurar padrão
            </button>
          </div>

          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Estilo do painel</p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3" role="group" aria-label="Estilo do painel">
              {HOME_STYLES.map((option) => {
                const active = homeStyle === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => applyHomeStyle(option.id)}
                    aria-pressed={active}
                    className={cn(
                      'rounded-[12px] border p-2.5 text-left transition-colors',
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-muted)]'
                        : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <StyleWire id={option.id} />
                    <span className="block text-[12.5px] font-medium">{option.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-[var(--text-muted)]">{option.summary}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-soft)]">Trocar o estilo reordena os blocos uma vez. Depois você pode mover e ocultar como quiser.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">Modo do dia:</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Modo do dia">
              {(Object.keys(LIFE_MODE_LABEL) as LifeMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void setSetting('life_mode', m)}
                  aria-pressed={lifeMode === m}
                  className={cn('chip !min-h-8 !px-2.5 !text-[11.5px]', lifeMode === m && 'chip-active')}
                >
                  {LIFE_MODE_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          <ul className="space-y-2">
            {dashLayout.order.map((id, idx) => {
              const meta = DASH_WIDGETS.find((w) => w.id === id)!;
              const hidden = dashLayout.hidden.includes(id);
              return (
                <li key={id} className={cn('flex items-center gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5', hidden && 'opacity-60')}>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">{meta.label}</p>
                    <p className="mt-0.5 hidden text-[11.5px] text-[var(--text-muted)] sm:block">{meta.hint}</p>
                  </div>
                  <button type="button" className="icon-btn !h-8 !w-8" onClick={() => moveWidget(id, -1)} disabled={idx === 0} aria-label={`Mover ${meta.label} para cima`} title="Mover para cima"><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" className="icon-btn !h-8 !w-8" onClick={() => moveWidget(id, 1)} disabled={idx === dashLayout.order.length - 1} aria-label={`Mover ${meta.label} para baixo`} title="Mover para baixo"><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" className="icon-btn !h-8 !w-8" onClick={() => toggleWidget(id)} aria-pressed={!hidden} aria-label={hidden ? `Mostrar ${meta.label}` : `Ocultar ${meta.label}`} title={hidden ? 'Mostrar seção' : 'Ocultar seção'}>
                    {hidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* -------------------------- Preciso da sua atenção -------------------- */}
      {widgetVisible('attention') && attention.length > 0 && (
        <div style={widgetStyle('attention')}><AttentionPanel items={attention} /></div>
      )}

      {/* ------------------------------- Hábitos de hoje ---------------------- */}
      {widgetVisible('habits') && (
        <section id="habitos-hoje" aria-label="Hábitos de hoje" style={widgetStyle('habits')} className="card p-4 md:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Hábitos de hoje</h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                {todayHabits.length === 0
                  ? 'Nada programado para hoje'
                  : doneHabits === todayHabits.length
                    ? 'Todos os hábitos de hoje concluídos.'
                    : `${doneHabits} de ${todayHabits.length} feitos`}
              </p>
            </div>
            <Link to="/habitos" className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline">Ver todos</Link>
          </div>

          {todayHabits.length === 0 ? (
            <p className="mt-2.5 text-[12.5px] leading-5 text-[var(--text-muted)]">
              Comece com algo pequeno: água, 10 minutos de leitura, alongar.{' '}
              <Link to="/habitos" className="font-medium text-[var(--accent)] hover:underline">Criar hábito</Link>
            </p>
          ) : (
            <>
              <div className="progress mt-2.5 !h-1.5">
                <span style={{ width: `${Math.round((doneHabits / todayHabits.length) * 100)}%` }} />
              </div>
              <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
                {todayHabits.slice(0, 8).map((h) => {
                  const done = h.logs.some((l) => l.date === today && l.completed);
                  return (
                    <button
                      key={h.id}
                      onClick={() => void markHabit(h.id)}
                      disabled={habitBusy === h.id}
                      aria-pressed={done}
                      className={cn(
                        'inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[12px] font-medium transition-all active:scale-95 disabled:opacity-70 sm:shrink',
                        done
                          ? 'border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent-muted)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
                      )}
                    >
                      <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]')}>
                        {done && <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />}
                      </span>
                      {h.name}
                    </button>
                  );
                })}
                {todayHabits.length > 8 && (
                  <Link to="/habitos" className="inline-flex min-h-[36px] items-center px-2 text-xs font-medium text-[var(--accent)] hover:underline">
                    +{todayHabits.length - 8}
                  </Link>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* ------------------------------ Foco + captura ------------------------ */}
      {widgetVisible('resume') && resumeItems.length > 0 && (
        <section aria-label="Continuar de onde parou" className="card p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Continuar de onde parou</h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">Coisas que você já começou. Continuam como estavam, nada foi concluído por você.</p>
            </div>
            <Link to="/tarefas" className="btn-ghost !min-h-8 text-xs">Ver tarefas <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
          </div>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {resumeItems.map((item) => (
              <li key={item.key}>
                <Link to={item.to} className="flex items-center justify-between gap-3 py-2.5 text-left hover:text-[var(--accent)]">
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium">{item.title}</span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-[var(--text-muted)]">{item.detail}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {widgetVisible('focus') && (
        <section
          style={widgetStyle('focus')}
          className="dash-focus overflow-hidden p-4 md:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="dash-overline inline-flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Prioridade de agora
            </p>
            <Link to="/tarefas" className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)]">Abrir tarefas</Link>
          </div>

          {focus ? (
            <>
              <h2 className="dash-focus-title mt-2 max-w-xl">{focus.title}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="badge badge-neutral">
                  {focus.dueDate === today ? 'Para hoje' : focus.dueDate ? formatDateBR(focus.dueDate) : 'Sem prazo'}
                  {focus.dueTime ? ` · ${focus.dueTime.slice(0, 5)}` : ''}
                </span>
                {focus.estimatedMinutes ? <span className="badge badge-neutral">~{focus.estimatedMinutes} min</span> : null}
              </div>
              {focus.description && (
                <p className="mt-2 line-clamp-2 max-w-xl text-[13px] leading-5 text-[var(--text-muted)]">{focus.description}</p>
              )}
              <div className="mt-3.5 flex flex-wrap gap-2">
                <button
                  className="btn-primary !min-h-10 text-[13px]"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await toggleTask(focus.id);
                      uiFeedback('success', useSettingsStore.getState().values);
                    } finally { setBusyAction(false); }
                  }}
                >
                  <Check className="h-4 w-4" aria-hidden="true" /> Concluir
                </button>
                <button className="btn-secondary !min-h-10 text-[13px]" disabled={busyAction} onClick={postponeFocus}>
                  Adiar para amanhã
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="dash-focus-title mt-2">Nada urgente agora</h2>
              <p className="mt-1.5 max-w-lg text-[13px] leading-5 text-[var(--text-muted)]">
                {dashboard.totalTodayCount > 0
                  ? 'As tarefas de hoje já foram concluídas. Você pode adiantar algo ou simplesmente descansar.'
                  : 'Use a captura rápida acima e a mais importante do momento aparece aqui.'}
              </p>
            </>
          )}
        </section>
      )}

      {/* ------------------------------ Linha do tempo + prioridades ---------- */}
      {widgetVisible('timeline') && !isFresh && (
        <div style={widgetStyle('timeline')} className="dash-timeline grid gap-4 xl:grid-cols-[1.3fr_1fr]">
          <section className="card p-4 md:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Seu dia</h2>
              <Link to="/agenda" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
                Agenda <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {(dayLoad.conflicts.length > 0 || dayLoad.level === 'overloaded') && (
              <div
                className="mt-3 rounded-[13px] border border-[color-mix(in_srgb,var(--warn)_35%,var(--border))] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)] p-3"
                role="status"
                aria-label="Conflitos e sobrecarga do dia"
              >
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-[var(--warn)]" aria-hidden="true" />
                  {dayLoad.conflicts.length > 0
                    ? `${dayLoad.conflicts.length} ${dayLoad.conflicts.length === 1 ? 'conflito de horário' : 'conflitos de horário'}`
                    : 'Dia sobrecarregado pelo que está marcado'}
                </p>
                {dayLoad.conflicts.slice(0, 2).map((conflict, index) => (
                  <p key={`${conflict.a.refId ?? conflict.a.label}:${conflict.b.refId ?? conflict.b.label}:${index}`} className="mt-1 text-[11.5px] leading-4 text-[var(--text-muted)]">
                    <span className="font-medium text-[var(--text)]">{conflict.a.label}</span> e <span className="font-medium text-[var(--text)]">{conflict.b.label}</span> se sobrepõem das {fmtMin(conflict.overlapStart)} às {fmtMin(conflict.overlapEnd)}.
                  </p>
                ))}
                {dayLoad.level === 'overloaded' && (
                  <p className="mt-1 text-[11.5px] leading-4 text-[var(--text-muted)]">
                    Rotina e compromissos ocupam {Math.round(dayLoad.loadPct)}% do tempo disponível. Nada foi mudado: escolha o que fica para depois.
                  </p>
                )}
                <Link to="/agenda" className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent)] hover:underline">
                  Ajustar na Agenda <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            )}

            {timeline.length === 0 ? (
              <EmptyState
                compact
                className="mt-3"
                icon={CalendarDays}
                title="Nenhum compromisso hoje"
                description="Aulas, provas, treinos e rotina aparecem aqui em ordem de horário."
                action={<Link to="/agenda" className="btn-secondary !min-h-9 text-xs">Adicionar evento</Link>}
              />
            ) : (
              <>
                <ol className="mt-3 space-y-0.5">
                  {timeline.slice(0, timelineLimit).map((entry, idx) => {
                    const isNow = nowMin >= entry.start && nowMin < entry.end && entry.tone === 'routine';
                    const isPast = entry.end <= nowMin;
                    const statusLabel = entry.status === 'done' ? 'Feita' : entry.status === 'skipped' ? 'Ignorada' : entry.status === 'postponed' ? 'Adiada' : null;
                    return (
                      <li
                        key={entry.key}
                        data-state={isNow ? 'now' : entry.status === 'done' ? 'done' : isPast ? 'past' : 'future'}
                        aria-current={isNow ? 'time' : undefined}
                        className={cn(
                          'timeline-row grid grid-cols-[48px_16px_1fr] items-start gap-2 rounded-[12px] py-2.5 transition-colors',
                          isNow && 'timeline-row-now',
                        )}
                      >
                        <div className="timeline-time pt-0.5 text-[11.5px] font-semibold tabular">
                          {entry.start >= 24 * 60 ? 'Dia' : fmtMin(entry.start)}
                        </div>
                        <div className="flex flex-col items-center pt-1">
                          <span
                            className={cn(
                              'timeline-dot flex h-3 w-3 items-center justify-center rounded-full',
                              entry.tone === 'routine' && 'timeline-dot-routine',
                            )}
                            style={{ background: entry.status === 'done' ? 'var(--ok)' : entry.tone === 'routine' ? 'var(--accent)' : 'var(--info)' }}
                            aria-hidden="true"
                          >
                            {entry.status === 'done' && <Check className="h-2 w-2 text-[var(--accent-contrast)]" strokeWidth={3} />}
                          </span>
                          {idx < Math.min(timeline.length, timelineLimit) - 1 && <span className="timeline-line mt-1 w-px flex-1 bg-[var(--border)]" aria-hidden="true" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className={cn('truncate text-[13px] font-medium', isNow && 'text-[var(--accent)]', entry.status === 'done' && 'timeline-title-done')}>{entry.title}</p>
                            {isNow && <span className="badge badge-ok">Agora</span>}
                            {entry.tone === 'routine' && statusLabel && (
                              <span className={cn('badge', entry.status === 'done' ? 'badge-ok' : entry.status === 'skipped' ? 'badge-neutral' : 'badge-warn')}>{statusLabel}</span>
                            )}
                          </div>
                          <p className="truncate text-[11.5px] leading-4 text-[var(--text-muted)]">{entry.subtitle}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {timeline.length > timelineLimit && (
                  <Link to="/agenda" className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent)] hover:underline">
                    +{timeline.length - timelineLimit} depois · ver agenda
                  </Link>
                )}
              </>
            )}
          </section>

          <section className="card p-4 md:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Também para hoje</h2>
              <Link to="/tarefas" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
                Tarefas <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {otherPriorities.length === 0 ? (
              <p className="mt-2.5 flex items-start gap-2 text-[12.5px] leading-5 text-[var(--text-muted)]">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                {focus ? 'Só essa prioridade no momento.' : 'Sem prioridades pendentes.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {otherPriorities.slice(0, 2).map((t) => (
                  <PriorityRow key={t.id} task={t} today={today} onToggle={async () => { await toggleTask(t.id); }} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ------------------------------ Mais do seu dia ---------------------- */}
      {!isFresh && <div className="flex flex-col gap-4">
        {!showMore ? (
          <button
            type="button"
            onClick={() => setShowMore(true)}
            aria-expanded={false}
            aria-controls="dashboard-more"
            className="dash-more"
          >
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-[var(--text)]">O resto do dia</span>
              <span className="mt-0.5 block text-[11.5px] font-normal text-[var(--text-muted)]">Plano sugerido, equilíbrio das áreas, próximos 7 dias, prazos e atalhos</span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
          </button>
        ) : (
          <div id="dashboard-more" className="flex flex-col gap-4">
            {widgetVisible('plan') && <div style={widgetStyle('plan')}><SmartPlanCard /></div>}

            {widgetVisible('balance') && (
              <section id="equilibrio" aria-label="Equilíbrio das áreas" style={widgetStyle('balance')} className="card p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Equilíbrio das áreas</h2>
                    <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">Últimos 7 dias. Só para perceber onde você passou mais ou menos tempo.</p>
                  </div>
                  <Link to="/relatorios" className="btn-ghost !min-h-8 text-xs">
                    Relatórios <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {balance.map((area) => (
                    <li key={area.id}>
                      <Link
                        to={area.to}
                        className="flex h-full flex-col gap-1 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5 transition-colors hover:border-[var(--border-strong)]"
                        title={area.hint}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-medium">{area.label}</span>
                          <span className={cn('badge', balanceBadgeClass[area.status])}>{areaStatusLabel(area.status)}</span>
                        </span>
                        <span className="text-[11.5px] text-[var(--text-muted)]">
                          {area.lastDate === null
                            ? 'Sem registros ainda'
                            : area.daysSince === 0
                              ? `Feito hoje · ${area.hits7} nos últimos 7 dias`
                              : `Há ${area.daysSince} ${area.daysSince === 1 ? 'dia' : 'dias'} · ${area.hits7} nos últimos 7 dias`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {widgetVisible('week') && (
              <section aria-label="Próximos 7 dias" style={widgetStyle('week')} className="card p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Próximos 7 dias</h2>
                    <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">Eventos, tarefas com prazo e entregas. Dias vazios continuam vazios.</p>
                  </div>
                  <Link to="/agenda" className="btn-ghost !min-h-8 text-xs">Abrir agenda <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {weekAhead.map((day) => (
                    <div key={day.date} className={cn('rounded-[12px] border border-[var(--border)] p-2.5', day.isToday && 'border-[color-mix(in_srgb,var(--accent)_35%,var(--border))] bg-[var(--accent-soft)]')}>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-soft)]">
                        {day.isToday ? 'Hoje' : weekdayName(new Date(`${day.date}T12:00:00`))}
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)]">{formatDateBR(day.date)}</p>
                      {day.count === 0 ? (
                        <p className="mt-1.5 text-[11.5px] text-[var(--text-soft)]">Livre</p>
                      ) : (
                        <ul className="mt-1.5 space-y-1">
                          {day.items.slice(0, 2).map((title, index) => (
                            <li key={`${day.date}:${index}`} className="truncate text-[12px]">{title}</li>
                          ))}
                          {day.count > 2 && <li className="text-[11px] text-[var(--text-soft)]">+{day.count - 2} item(ns)</li>}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {widgetVisible('quick') && (
              <section aria-label="Resumo do mês" style={widgetStyle('quick')} className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <QuickTile
                  to="/projetos" icon={FolderKanban} label="Projetos ativos"
                  value={String(projects.filter((p) => p.status === 'active').length)}
                  hint={projects.length === 0 ? 'Crie seu primeiro projeto' : `${projects.filter((p) => p.status === 'done').length} concluído(s)`}
                />
                <QuickTile
                  to="/financas" icon={Wallet} label="Saldo do mês"
                  sensitive
                  value={(finMonth.income - finMonth.expense).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}
                  hint={finMonth.income + finMonth.expense === 0 ? 'Sem movimentações neste mês' : `Entrou ${finMonth.income.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}`}
                  tone={finMonth.income - finMonth.expense < 0 ? 'danger' : 'default'}
                  smallValue
                />
                <QuickTile
                  to="/lazer" icon={Gamepad2} label="Lazer"
                  value={String(leisureWishlist)}
                  hint={leisureWishlist > 0 ? 'ideia(s) para quando estiver livre' : 'Adicione algo para o tempo livre'}
                />
                <QuickTile
                  to="/jogos" icon={Joystick} label="Pausa"
                  value={gameRecords.plays > 0 ? String(gameRecords.plays) : '—'}
                  hint={gameRecords.plays > 0 ? 'partida(s) de memória, reflexo e cálculo' : 'Três jogos de dois minutos'}
                />
              </section>
            )}

            {widgetVisible('deadlines') && (
              <div style={widgetStyle('deadlines')} className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
                <section className="card p-4 md:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Próximos prazos</h2>
                    <Link to="/trabalhos" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
                      Trabalhos <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {pendingAssignments.length === 0 ? (
                    <p className="mt-2.5 text-[12.5px] leading-5 text-[var(--text-muted)]">
                      Nenhum trabalho pendente. <Link to="/trabalhos" className="font-medium text-[var(--accent)] hover:underline">Cadastrar entrega</Link>
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {pendingAssignments.slice(0, 3).map((a) => {
                        const overdue = isAssignmentOverdue(a, today);
                        const doneSteps = a.steps.filter((s) => s.completed).length;
                        const pct = a.steps.length > 0 ? Math.round((doneSteps / a.steps.length) * 100) : 0;
                        return (
                          <Link key={a.id} to="/trabalhos" className="block rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5 transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-muted)]">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium">{a.title}</p>
                                <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                  {a.dueDate ? `Prazo ${formatDateBR(a.dueDate)}` : 'Sem prazo'}
                                  {a.steps.length > 0 ? ` · ${doneSteps}/${a.steps.length} etapas` : ''}
                                </p>
                              </div>
                              {overdue ? <span className="badge badge-danger shrink-0">Atrasado</span> : a.dueDate === today ? <span className="badge badge-warn shrink-0">Hoje</span> : null}
                            </div>
                            {a.steps.length > 0 && <div className="progress mt-2 !h-1"><span style={{ width: `${pct}%` }} /></div>}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="card p-4 md:p-5">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Atalhos do modo {LIFE_MODE_LABEL[lifeMode].toLowerCase()}</h2>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {modeTiles.map((t) => <ModuleTile key={t.to} to={t.to} icon={t.icon} label={t.label} hint={t.hint} />)}
                  </div>
                  <Link to="/menu" className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent)] hover:underline">
                    Todos os módulos <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </section>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowMore(false)}
              aria-expanded
              aria-controls="dashboard-more"
              className="btn-ghost self-start text-xs"
            >
              Recolher
            </button>
          </div>
        )}
      </div>}

      <AvatarPicker open={avatarOpen} onClose={() => setAvatarOpen(false)} />
      <OrganizeRitual open={ritualOpen} onClose={() => setRitualOpen(false)} />
    </div>
  );
}


/** Miniatura do estilo: mostra a diferença de estrutura, não só o nome. */
function StyleWire({ id }: { id: HomeStyle }) {
  if (id === 'agenda') {
    return (
      <span aria-hidden="true" className="mb-1.5 flex h-8 gap-1">
        <span className="flex w-[58%] flex-col justify-between rounded-[3px] border-t-2 border-[var(--text)] bg-[color-mix(in_srgb,var(--text)_6%,transparent)] px-1 py-1">
          <span className="h-[2px] w-full rounded-full bg-[var(--text-muted)]" />
          <span className="h-[2px] w-3/4 rounded-full bg-[var(--border-strong)]" />
          <span className="h-[2px] w-2/3 rounded-full bg-[var(--border-strong)]" />
        </span>
        <span className="flex flex-1 flex-col gap-1">
          <span className="h-1/2 rounded-[3px] bg-[color-mix(in_srgb,var(--text)_6%,transparent)]" />
          <span className="h-1/2 rounded-[3px] bg-[color-mix(in_srgb,var(--text)_6%,transparent)]" />
        </span>
      </span>
    );
  }
  if (id === 'minimal') {
    return (
      <span aria-hidden="true" className="mb-1.5 flex h-8 flex-col justify-center gap-1.5">
        <span className="h-[1px] w-full bg-[var(--border-strong)]" />
        <span className="h-[1px] w-5/6 bg-[var(--border-strong)]" />
        <span className="h-[1px] w-2/3 bg-[var(--border-strong)]" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="mb-1.5 grid h-8 grid-cols-2 gap-1">
      <span className="rounded-[3px] bg-[color-mix(in_srgb,var(--text)_8%,transparent)]" />
      <span className="rounded-[3px] bg-[color-mix(in_srgb,var(--text)_8%,transparent)]" />
      <span className="col-span-2 rounded-[3px] bg-[color-mix(in_srgb,var(--text)_8%,transparent)]" />
    </span>
  );
}

function fmtMin(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function capitalize(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

/* ------------------------------- Subcomponentes ------------------------------ */

function PriorityRow({ task, today, onToggle }: { task: TaskWithSubtasks; today: string; onToggle: () => Promise<void> }) {
  const overdue = !!task.dueDate && task.dueDate < today;
  return (
    <div className="card-flat flex items-start gap-3 p-4">
      <button
        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border-strong)] text-transparent transition-all hover:border-[var(--accent)] hover:bg-[var(--accent-muted)] hover:text-[var(--accent)]"
        aria-label={`Concluir ${task.title}`}
        onClick={() => void onToggle()}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-5">{task.title}</p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {task.dueDate ? (task.dueDate === today ? 'Hoje' : formatDateBR(task.dueDate)) : 'Sem prazo'}
          {task.dueTime ? ` · ${task.dueTime.slice(0, 5)}` : ''}
          {' · '}{categoryLabel(task.category)}
        </p>
      </div>
      {overdue && <span className="badge badge-danger shrink-0">Atrasada</span>}
      {!overdue && task.priority === 'urgent' && <span className="badge badge-danger shrink-0">Urgente</span>}
    </div>
  );
}

function ModuleTile({ to, icon: Icon, label, hint }: { to: string; icon: typeof ListChecks; label: string; hint: string }) {
  return (
    <Link to={to} className="group rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-muted)]">
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--bg-elev)] text-[var(--text-muted)] shadow-[var(--shadow-xs)] transition-colors group-hover:text-[var(--accent)]">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <p className="mt-2.5 text-sm font-medium">{label}</p>
      <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">{hint}</p>
    </Link>
  );
}

function QuickTile({ to, icon: Icon, label, value, hint, tone = 'default', smallValue, sensitive = false }: {
  to: string; icon: typeof ListChecks; label: string; value: string; hint: string; tone?: 'default' | 'ok' | 'danger'; smallValue?: boolean; sensitive?: boolean;
}) {
  return (
    <Link to={to} className="quick-tile group">
      <div className="flex items-center justify-between gap-2">
        <span className="quick-tile-icon"><Icon className="h-4 w-4" aria-hidden="true" /></span>
        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-soft)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" aria-hidden="true" />
      </div>
      <p className="mt-3 text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p className={cn('mt-0.5 font-semibold tabular tracking-[-0.02em]', sensitive && 'sensitive-amount', smallValue ? 'text-[19px] md:text-[21px]' : 'text-[24px] md:text-[27px]', tone === 'ok' && 'text-[var(--ok)]', tone === 'danger' && 'text-[var(--danger)]')}>{value}</p>
      <p className="mt-1 text-[11.5px] leading-4 text-[var(--text-muted)]">{hint}</p>
    </Link>
  );
}

function AttentionPanel({ items }: { items: AttentionItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items.slice(0, 12) : items.slice(0, 4);
  const hidden = items.length - shown.length;
  return (
    <section className="card overflow-hidden" aria-label="Preciso da sua atenção">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4 md:px-6">
        <div className="flex items-center gap-3">
          <span className={cn('relative flex h-9 w-9 items-center justify-center rounded-[12px]', items.length === 0 ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-[var(--warn)]')}>
            {items.length === 0 ? <Check className="h-4 w-4" aria-hidden="true" /> : <BellRing className="h-4 w-4" aria-hidden="true" />}
            {items.length > 0 && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-elev)] bg-[var(--warn)]" aria-hidden="true" />}
          </span>
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">O que pede atenção</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {items.length === 0 ? 'Nenhum problema identificado agora.' : `${items.length} ${items.length === 1 ? 'ponto real pede atenção' : 'pontos reais pedem atenção'} · calculado com seus dados`}
            </p>
          </div>
        </div>
        {items.length > 4 && (
          <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? 'Mostrar menos' : `Ver todos (${items.length})`}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-4 text-sm leading-6 text-[var(--text-muted)] md:px-6">
          Sem tarefas atrasadas, conflitos de horário ou hábitos em queda agora. Se algo mudar, aparece aqui.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {shown.map((item) => {
            const Icon = attentionIcon[item.kind] ?? CircleAlert;
            const tone = item.severity === 'high' ? 'danger' : item.severity === 'medium' ? 'warn' : 'neutral';
            return (
              <li key={item.id} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[var(--bg-subtle)] sm:flex-row sm:items-start md:px-6">
                <span className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]',
                  tone === 'danger' ? 'bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]'
                    : tone === 'warn' ? 'bg-[color-mix(in_srgb,var(--warn)_12%,transparent)] text-[var(--warn)]'
                      : 'bg-[var(--bg-muted)] text-[var(--text-muted)]',
                )}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium leading-5">{item.title}</p>
                    {item.meta && (
                      <span className={cn('badge', tone === 'danger' ? 'badge-danger' : tone === 'warn' ? 'badge-warn' : 'badge-neutral')}>{item.meta}</span>
                    )}
                  </div>
                  <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">{item.detail}</p>
                </div>
                <Link to={item.to} className="inline-flex shrink-0 items-center gap-1 self-start rounded-[10px] px-2.5 py-1.5 text-[13px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-muted)]">
                  {item.actionLabel} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {!expanded && hidden > 0 && (
        <div className="border-t border-[var(--border)] px-5 py-2.5 text-xs text-[var(--text-muted)] md:px-6">
          + {hidden} {hidden === 1 ? 'outro ponto' : 'outros pontos'}, toque em "Ver todos" para expandir.
        </div>
      )}
    </section>
  );
}
