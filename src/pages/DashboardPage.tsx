import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock, ArrowDown, ArrowRight, ArrowUp, BellRing, BookHeart, BookOpen, BriefcaseBusiness, CalendarDays, Check, CircleAlert, Clock, Code2, Dumbbell,
  Eye, EyeOff, FileText, Flame, FolderKanban, Gamepad2, HeartPulse, ListChecks, Pencil, Plus, RotateCcw, Scissors, Sparkles, TriangleAlert, Wallet,
} from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore, addDays } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useRoutineStore } from '@/stores/routineStore';
import { useProjectStore } from '@/stores/projectStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { listLeisure, listTransactions } from '@/services/life';
import { SmartPlanCard } from '@/components/SmartPlanCard';
import { getDashboardTasks } from '@/services/priorities';
import { isAssignmentDone, isAssignmentOverdue } from '@/services/assignments';
import { buildAttentionItems, evaluateDayLoad, expandRoutineDay, type AttentionItem, type AttentionKind } from '@/services/routineEngine';
import { isScheduledOn } from '@/services/habits';
import { describeDayContext } from '@/services/dayContext';
import { fetchHolidays, fetchWeather, findHoliday, parseIntegrationSettings, weatherHeadline, type WeatherInfo } from '@/services/integrations';
import { areaStatusLabel, areasNeedingAttention, computeAreaBalance, type AreaStatus } from '@/services/balance';
import { cn, formatDateBR, todayISO, weekdayName } from '@/utils/date';
import { greetingLine, parseIdentity } from '@/services/identity';
import { IdentityCard } from '@/features/profile/IdentityCard';
import { LIFE_MODE_HINT, LIFE_MODE_LABEL, parseLifeMode, type LifeMode } from '@/utils/menuPrefs';
import { categoryLabel } from '@/utils/labels';
import type { TaskWithSubtasks } from '@/types';

const eventTypeLabel: Record<string, string> = {
  class: 'Aula', exam: 'Prova', assignment: 'Trabalho', appointment: 'Compromisso', workout: 'Treino', personal: 'Pessoal', other: 'Evento',
};

type DashWidgetId = 'quick' | 'attention' | 'focus' | 'balance' | 'plan' | 'timeline' | 'deadlines';
const DASH_WIDGETS: Array<{ id: DashWidgetId; label: string; hint: string }> = [
  { id: 'quick', label: 'Visão rápida', hint: 'Hábitos, projetos, saldo do mês e lazer' },
  { id: 'attention', label: 'Preciso da sua atenção', hint: 'Atrasos, prazos, conflitos e pendências' },
  { id: 'focus', label: 'Foco agora + captura rápida', hint: 'Prioridade do momento e adicionar tarefa' },
  { id: 'balance', label: 'Equilíbrio das áreas', hint: 'Estudo, projetos, treino, autocuidado e casa — o que ficou de lado' },
  { id: 'plan', label: 'Plano sugerido do dia', hint: 'Blocos livres com bloqueios fixos respeitados' },
  { id: 'timeline', label: 'Agenda e rotina de hoje', hint: 'Linha do tempo e próximas prioridades' },
  { id: 'deadlines', label: 'Próximos prazos e atalhos', hint: 'Trabalhos, atalhos do modo e menu' },
];
const DASH_WIDGET_IDS = DASH_WIDGETS.map((w) => w.id);

function parseDashLayout(raw: string | undefined): { order: DashWidgetId[]; hidden: DashWidgetId[] } {
  try {
    const parsed = raw ? JSON.parse(raw) as { order?: unknown; hidden?: unknown } : {};
    const isId = (v: unknown): v is DashWidgetId => typeof v === 'string' && (DASH_WIDGET_IDS as string[]).includes(v);
    const orderRaw = Array.isArray(parsed.order) ? parsed.order.filter(isId) : [];
    const order = [...new Set<DashWidgetId>([...orderRaw, ...DASH_WIDGET_IDS])];
    const hidden = Array.isArray(parsed.hidden) ? [...new Set(parsed.hidden.filter(isId))] : [];
    return { order, hidden };
  } catch {
    return { order: [...DASH_WIDGET_IDS], hidden: [] };
  }
}

const balanceBadgeClass: Record<AreaStatus, string> = {
  ok: 'badge-ok',
  atencao: 'badge-warn',
  negligenciada: 'badge-danger',
  'sem-dados': 'badge-neutral',
};

const attentionIcon: Record<AttentionKind, typeof CircleAlert> = {
  conflict: TriangleAlert, overload: Flame, overdue: CircleAlert, deadline: Clock, assignment: BriefcaseBusiness,
  habit: HeartPulse, forgotten: ListChecks, routine_missed: CalendarDays, unscheduled: Sparkles,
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
  const dashLayout = useMemo(() => parseDashLayout(values.dash_layout), [values.dash_layout]);
  const saveLayout = (next: { order: DashWidgetId[]; hidden: DashWidgetId[] }) => {
    void setSetting('dash_layout', JSON.stringify(next));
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
  const [savingQuick, setSavingQuick] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [habitBusy, setHabitBusy] = useState<string | null>(null);
  const projects = useProjectStore((s) => s.projects);
  const loadProjects = useProjectStore((s) => s.load);
  const [finMonth, setFinMonth] = useState<{ income: number; expense: number }>({ income: 0, expense: 0 });
  const [leisureWishlist, setLeisureWishlist] = useState(0);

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
    void loadEvents(today, today);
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
  const attentionAreas = useMemo(() => areasNeedingAttention(balance), [balance]);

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

  const todayHabits = useMemo(() => habits.filter((h) => h.active && isScheduledOn(h, today)), [habits, today]);
  const doneHabits = todayHabits.filter((h) => h.logs.some((l) => l.date === today && l.completed)).length;

  const focus = dashboard.priorities[0] ?? null;
  const otherPriorities = dashboard.priorities.slice(1, 4);
  const completionPct = dashboard.totalTodayCount > 0 ? Math.round((dashboard.completedTodayCount / dashboard.totalTodayCount) * 100) : 0;
  const greeting = greetingLine(identity, now);
  const dateLabel = `${capitalize(weekdayName(now))}, ${now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}`;
  const timeLabel = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nowMin = toMin(timeLabel.replace(':', ':'));
  const nextEntry = timeline.find((e) => e.end > nowMin && e.start >= nowMin) ?? null;
  const loadLabel = { free: 'Dia tranquilo', balanced: 'Equilibrado', busy: 'Dia cheio', overloaded: 'Sobrecarga' }[dayLoad.level];

  const submitQuick = async () => {
    const title = quickTitle.trim();
    if (!title) return;
    setSavingQuick(true);
    try {
      await createTask({ title, dueDate: today, priority: 'medium', category: 'personal', status: 'pending' });
      setQuickTitle('');
    } finally {
      setSavingQuick(false);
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
    setHabitBusy(habitId);
    try { await toggleHabit(habitId, today); } finally { setHabitBusy(null); }
  };

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      {/* ------------------------------ Herói do dia -------------------------- */}
      <header className="hero-card p-5 md:p-7">
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3.5">
              <Link
                to="/configuracoes"
                className="hero-avatar shrink-0 transition-transform hover:scale-[1.04]"
                title={identity.name ? `${identity.name} — editar identidade` : 'Escolher seu avatar'}
                aria-label="Editar sua identidade e avatar"
              >
                <span aria-hidden="true">{identity.avatar}</span>
              </Link>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--accent)]">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                  {greeting}
                </p>
                <h1 className="page-title mt-1 !text-[clamp(1.5rem,4vw,2rem)]">Meu dia</h1>
                <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                  {dateLabel} <span className="text-[var(--text-soft)]">·</span> {timeLabel}
                </p>
                {identity.tagline && (
                  <p className="mt-1 text-xs italic text-[var(--text-soft)]">“{identity.tagline}”</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <ProgressRing pct={completionPct} label={`${completionPct}% das tarefas de hoje`} />
              <div className="hidden min-w-0 sm:block">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Seu dia</p>
                <p className="mt-0.5 text-sm font-medium tabular">
                  {dashboard.completedTodayCount} de {dashboard.totalTodayCount} tarefa{dashboard.totalTodayCount === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">{loadLabel} · {dayLoad.loadPct}% da carga</p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Resumo rápido do dia">
            <span className="stat-pill">
              <span className="stat-pill-icon"><ListChecks className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">Tarefas</span>
                <span className="block text-[13px] font-semibold tabular">{dashboard.completedTodayCount}/{dashboard.totalTodayCount}</span>
              </span>
            </span>
            <span className="stat-pill">
              <span className="stat-pill-icon"><HeartPulse className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">Hábitos</span>
                <span className="block text-[13px] font-semibold tabular">{todayHabits.length > 0 ? `${doneHabits}/${todayHabits.length}` : '—'}</span>
              </span>
            </span>
            <span className="stat-pill">
              <span className="stat-pill-icon"><Clock className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">Próximo</span>
                <span className="block text-[13px] font-semibold tabular">{nextEntry ? fmtMin(nextEntry.start) : 'Livre'}</span>
              </span>
            </span>
            {dashboard.overdue.length > 0 && (
              <Link to="/tarefas" className="stat-pill" title="Revisar tarefas atrasadas">
                <span className="stat-pill-icon !bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] !text-[var(--danger)]"><CircleAlert className="h-4 w-4" aria-hidden="true" /></span>
                <span className="min-w-0">
                  <span className="block text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">Atrasadas</span>
                  <span className="block text-[13px] font-semibold tabular text-[var(--danger)]">{dashboard.overdue.length}</span>
                </span>
              </Link>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Modo atual">
            {(Object.keys(LIFE_MODE_LABEL) as LifeMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => void setSetting('life_mode', m)}
                aria-pressed={lifeMode === m}
                className={cn('chip !min-h-8 !px-3 !text-xs', lifeMode === m && 'chip-active')}
              >
                {LIFE_MODE_LABEL[m]}
              </button>
            ))}
            <span className="ml-1 hidden text-[11px] text-[var(--text-soft)] lg:inline">{LIFE_MODE_HINT[lifeMode]}</span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/tarefas" className="btn-primary">
              <ListChecks className="h-4 w-4" aria-hidden="true" /> Ver tarefas
            </Link>
            <Link to="/planejamento" className="btn-secondary">
              <CalendarDays className="h-4 w-4" aria-hidden="true" /> Planejamento
            </Link>
            <button type="button" className="btn-ghost" aria-expanded={customizing} aria-controls="dashboard-customize" onClick={() => setCustomizing((v) => !v)}>
              <Pencil className="h-4 w-4" aria-hidden="true" /> {customizing ? 'Concluir' : 'Personalizar'}
            </button>
          </div>
        </div>
      </header>

      {/* ---------------------- Contexto do dia (aula/quarta/domingo/férias) */}
      <section
        aria-label="Contexto do dia"
        className="rounded-[18px] border border-[color-mix(in_srgb,var(--accent)_22%,var(--border))] bg-[linear-gradient(120deg,color-mix(in_srgb,var(--accent)_8%,var(--bg-elev)),var(--bg-elev)_70%)] p-4 md:p-5"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="badge badge-info">{dayContext.label}</span>
          <p className="min-w-0 flex-1 text-sm leading-6 text-[var(--text-muted)]">{dayContext.summary}</p>
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {dayContext.priorities.slice(0, 4).map((item) => (
            <li key={item} className="chip !min-h-8 !cursor-default !px-3 !text-xs">{item}</li>
          ))}
          {weatherLine && (
            <li className="chip !min-h-8 !cursor-default !px-3 !text-xs" title="Open-Meteo · atualizado a cada hora">
              {weatherNow?.rainAt ? '☔' : '🌤'} {weatherLine}
            </li>
          )}
        </ul>
        {attentionAreas.length > 0 && (
          <p className="mt-3 text-xs leading-5 text-[var(--text-muted)]">
            <span className="text-warn">Pedindo atenção:</span>{' '}
            {attentionAreas.slice(0, 3).map((a) => a.label).join(' · ')} — detalhes em{' '}
            <a href="#equilibrio" className="underline decoration-dotted underline-offset-2">Equilíbrio das áreas</a>.
          </p>
        )}
      </section>

      {!identity.onboarded && <IdentityCard variant="prompt" />}

      {booted && tasks.length === 0 && habits.length === 0 && routines.length === 0 && projects.length === 0 && (
        <section aria-label="Primeiros passos" className="card border-[color-mix(in_srgb,var(--accent)_24%,var(--border))] p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="section-title">Primeiros passos</p>
              <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">Tudo começa carregando sua rotina</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                Em <strong>Dados → Importar → Usar rotina completa</strong> existe um pacote pronto com a rotina de aula, quarta-feira,
                domingo e férias, treinos A/B/C, hábitos, alarmes, projetos e notas. Você vê a prévia antes de aplicar e pode editar tudo depois.
              </p>
            </div>
            <Link to="/dados" className="btn-primary shrink-0">
              <Sparkles className="h-4 w-4" aria-hidden="true" /> Carregar rotina completa
            </Link>
          </div>
        </section>
      )}

      {customizing && (
        <section id="dashboard-customize" className="card order-1 space-y-3 p-5" aria-label="Personalizar widgets do painel">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="section-title">Personalizar painel</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">Oculte o que não usa e mude a ordem das seções abaixo dos indicadores. Fica salvo neste aparelho — nada é apagado.</p>
            </div>
            <button type="button" className="btn-ghost !min-h-8 text-xs" onClick={() => saveLayout({ order: [...DASH_WIDGET_IDS], hidden: [] })}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restaurar padrão
            </button>
          </div>
          <ul className="space-y-2">
            {dashLayout.order.map((id, idx) => {
              const meta = DASH_WIDGETS.find((w) => w.id === id)!;
              const hidden = dashLayout.hidden.includes(id);
              return (
                <li key={id} className={cn('flex items-center gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5 sm:p-3', hidden && 'opacity-60')}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{meta.label}</p>
                    <p className="mt-0.5 hidden text-xs text-[var(--text-muted)] sm:block">{meta.hint}</p>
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

      {/* ------------------------------ Indicadores --------------------------- */}
      <section aria-label="Resumo do dia" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          to="/tarefas" icon={ListChecks} label="Tarefas de hoje"
          value={`${dashboard.completedTodayCount}/${dashboard.totalTodayCount}`}
          hint={dashboard.totalTodayCount === 0 ? 'Nenhuma tarefa para hoje' : `${completionPct}% concluído`}
          progress={dashboard.totalTodayCount > 0 ? completionPct : undefined}
        />
        <KpiCard
          to="/tarefas" icon={CircleAlert} label="Atrasadas"
          value={String(dashboard.overdue.length)}
          hint={dashboard.overdue.length === 0 ? 'Nada em atraso' : 'Toque para revisar e reagendar'}
          tone={dashboard.overdue.length > 0 ? 'danger' : 'ok'}
        />
        <KpiCard
          to="/planejamento" icon={Flame} label="Carga de hoje"
          value={`${dayLoad.loadPct}%`}
          hint={`${loadLabel} · ${Math.round(dayLoad.plannedMinutes / 6) / 10}h de ${Math.round(dayLoad.availableMinutes / 6) / 10}h`}
          progress={Math.min(100, dayLoad.loadPct)}
          tone={dayLoad.level === 'overloaded' ? 'danger' : dayLoad.level === 'busy' ? 'warn' : 'default'}
        />
        <KpiCard
          to={nextEntry?.tone === 'routine' ? '/planejamento' : '/agenda'} icon={Clock} label="Próximo bloco"
          value={nextEntry ? fmtMin(nextEntry.start) : 'Livre'}
          hint={nextEntry ? nextEntry.title : 'Sem mais compromissos hoje'}
          smallValue={!!nextEntry}
        />
      </section>

      {/* ------------------------------ Visão rápida -------------------------- */}
      {widgetVisible('quick') && (
      <section aria-label="Visão rápida" style={widgetStyle('quick')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <QuickTile
          to="/habitos" icon={HeartPulse} label="Hábitos hoje"
          value={todayHabits.length > 0 ? `${doneHabits}/${todayHabits.length}` : '—'}
          hint={todayHabits.length > 0 ? (doneHabits === todayHabits.length ? 'Todos feitos. Excelente.' : `${todayHabits.length - doneHabits} restante(s) hoje`) : 'Nenhum hábito para hoje'}
          tone={todayHabits.length > 0 && doneHabits === todayHabits.length ? 'ok' : 'default'}
        />
        <QuickTile
          to="/projetos" icon={FolderKanban} label="Projetos ativos"
          value={String(projects.filter((p) => p.status === 'active').length)}
          hint={projects.length === 0 ? 'Crie seu primeiro projeto' : `${projects.filter((p) => p.status === 'done').length} concluído(s)`}
        />
        <QuickTile
          to="/financas" icon={Wallet} label="Saldo do mês"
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
      </section>
      )}

      {/* -------------------------- Preciso da sua atenção -------------------- */}
      {widgetVisible('attention') && <div style={widgetStyle('attention')}><AttentionPanel items={attention} /></div>}

      {/* ------------------------------ Foco + Hoje --------------------------- */}
      {widgetVisible('focus') && (
      <div style={widgetStyle('focus')} className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <section className="relative overflow-hidden rounded-[22px] border border-[color-mix(in_srgb,var(--accent)_26%,var(--border))] bg-[linear-gradient(150deg,color-mix(in_srgb,var(--accent)_13%,var(--bg-elev)),var(--bg-elev)_58%)] p-5 shadow-[var(--shadow)] md:p-7">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--accent)] opacity-[0.08] blur-3xl" aria-hidden="true" />
          <div className="relative">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-contrast)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <p className="section-title !text-[var(--accent)]">Foco agora</p>
            </div>

            {focus ? (
              <>
                <h2 className="mt-4 max-w-xl text-[22px] font-semibold leading-tight tracking-[-0.02em] md:text-[28px]">{focus.title}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]">
                  <span className="badge badge-neutral">{categoryLabel(focus.category)}</span>
                  <span className="badge badge-neutral">
                    {focus.dueDate === today ? 'Para hoje' : focus.dueDate ? `Prazo ${formatDateBR(focus.dueDate)}` : 'Sem prazo'}
                    {focus.dueTime ? ` às ${focus.dueTime.slice(0, 5)}` : ''}
                  </span>
                  {focus.estimatedMinutes ? <span className="badge badge-neutral">~{focus.estimatedMinutes} min</span> : null}
                </div>
                {focus.description && <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--text-muted)]">{focus.description}</p>}
                <div className="mt-6 flex flex-wrap gap-2">
                  <button className="btn-primary" disabled={busyAction} onClick={async () => {
                    setBusyAction(true);
                    try { await toggleTask(focus.id); } finally { setBusyAction(false); }
                  }}>
                    <Check className="h-4 w-4" aria-hidden="true" /> Concluir
                  </button>
                  <button className="btn-secondary" disabled={busyAction} onClick={postponeFocus}>Adiar para amanhã</button>
                  <Link to="/tarefas" className="btn-ghost">Detalhes</Link>
                </div>
              </>
            ) : (
              <>
                <h2 className="mt-4 max-w-xl text-[22px] font-semibold leading-tight tracking-[-0.02em] md:text-[28px]">Nada urgente agora</h2>
                <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--text-muted)]">
                  {dashboard.totalTodayCount > 0
                    ? 'As tarefas de hoje já foram concluídas. Respire — você pode adiantar algo ou simplesmente descansar.'
                    : 'Quando você adicionar uma tarefa, a mais importante do momento aparece aqui. Uma coisa por vez.'}
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Link to="/tarefas" className="btn-secondary">Ver tarefas</Link>
                  <Link to="/agenda" className="btn-ghost">Abrir agenda</Link>
                </div>
              </>
            )}

            {dashboard.totalTodayCount > 0 && (
              <div className="mt-7 max-w-md">
                <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Progresso de hoje</span>
                  <span className="font-medium text-[var(--text)]">{completionPct}%</span>
                </div>
                <div className="progress"><span style={{ width: `${completionPct}%` }} /></div>
              </div>
            )}
          </div>
        </section>

        <section className="card flex flex-col p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="section-title">Captura rápida</p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Adicionar tarefa</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Só o título. Você ajusta prazo e prioridade depois, se quiser.</p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)]">
              <Plus className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void submitQuick(); }}>
            <input
              className="input"
              placeholder="Ex.: Estudar 15 min de matemática"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              aria-label="Título da nova tarefa"
              maxLength={120}
            />
            <button type="submit" className="btn-primary shrink-0 px-4" disabled={savingQuick || !quickTitle.trim()}>
              {savingQuick ? '...' : 'Adicionar'}
            </button>
          </form>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <MiniStat label="Hoje" value={String(dashboard.totalTodayCount)} />
            <MiniStat label="Feitas" value={String(dashboard.completedTodayCount)} tone="ok" />
            <MiniStat label="Atrasadas" value={String(dashboard.overdue.length)} tone={dashboard.overdue.length > 0 ? 'danger' : 'default'} />
          </div>

          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Hábitos de hoje</p>
              <span className="text-xs text-[var(--text-muted)]">{todayHabits.length === 0 ? 'Nenhum' : `${doneHabits}/${todayHabits.length}`}</span>
            </div>
            {todayHabits.length === 0 ? (
              <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
                Nenhum hábito programado para hoje.{' '}
                <Link to="/habitos" className="font-medium text-[var(--accent)] hover:underline">Criar hábito</Link>
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {todayHabits.slice(0, 6).map((h) => {
                  const done = h.logs.some((l) => l.date === today && l.completed);
                  return (
                    <button
                      key={h.id}
                      onClick={() => void markHabit(h.id)}
                      disabled={habitBusy === h.id}
                      aria-pressed={done}
                      className={cn(
                        'inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95',
                        done ? 'border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent-muted)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
                      )}
                    >
                      <span className={cn('flex h-4 w-4 items-center justify-center rounded-full border', done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]')}>
                        {done && <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />}
                      </span>
                      {h.name}
                    </button>
                  );
                })}
                {todayHabits.length > 6 && <Link to="/habitos" className="inline-flex min-h-[38px] items-center px-2 text-xs font-medium text-[var(--accent)] hover:underline">+{todayHabits.length - 6}</Link>}
              </div>
            )}
          </div>
        </section>
      </div>
      )}

      {widgetVisible('balance') && (
        <section id="equilibrio" aria-label="Equilíbrio das áreas" style={widgetStyle('balance')} className="card p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="section-title">Equilíbrio das áreas</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                Últimos 7 dias. Nenhuma área é obrigação — só um jeito de perceber o que ficou de lado sem perceber.
              </p>
            </div>
            <Link to="/relatorios" className="btn-ghost !min-h-8 text-xs">
              Relatórios <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {balance.map((area) => (
              <li key={area.id}>
                <Link
                  to={area.to}
                  className="flex h-full flex-col gap-1 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 transition-colors hover:border-[var(--border-strong)]"
                  title={area.hint}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{area.label}</span>
                    <span className={cn('badge', balanceBadgeClass[area.status])}>{areaStatusLabel(area.status)}</span>
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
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

      {widgetVisible('plan') && <div style={widgetStyle('plan')}><SmartPlanCard /></div>}

      {/* ------------------------------ Timeline + Prioridades --------------- */}
      {widgetVisible('timeline') && (
      <div style={widgetStyle('timeline')} className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
        <section className="card p-5 md:p-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="section-title">Linha do tempo</p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Agenda e rotina de hoje</h2>
            </div>
            <Link to="/agenda" className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] hover:underline">
              Abrir agenda <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {timeline.length === 0 ? (
            <div className="empty-state mt-4">
              <div className="empty-icon"><CalendarDays className="h-5 w-5" aria-hidden="true" /></div>
              <p className="text-sm font-medium">Nenhum compromisso hoje</p>
              <p className="mt-1 max-w-sm text-sm leading-6 text-[var(--text-muted)]">Aulas, provas, treinos, eventos e atividades da rotina aparecem aqui em ordem de horário.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Link to="/agenda" className="btn-secondary">Adicionar evento</Link>
                <Link to="/planejamento" className="btn-ghost">Montar rotina</Link>
              </div>
            </div>
          ) : (
            <ol className="mt-4 space-y-1">
              {timeline.map((entry, idx) => {
                const isNow = nowMin >= entry.start && nowMin < entry.end && entry.tone === 'routine';
                const isPast = entry.end <= nowMin;
                const statusLabel = entry.status === 'done' ? 'Feita' : entry.status === 'skipped' ? 'Ignorada' : entry.status === 'postponed' ? 'Adiada' : null;
                return (
                  <li key={entry.key} className={cn('grid grid-cols-[54px_18px_1fr] items-start gap-2 rounded-[12px] py-2.5 transition-colors', isNow && 'bg-[var(--accent-soft)] px-2 -mx-2', isPast && !isNow && 'opacity-60')}>
                    <div className="pt-0.5 text-xs font-semibold tabular text-[var(--text-muted)]">
                      {entry.start >= 24 * 60 ? 'Dia' : fmtMin(entry.start)}
                      {entry.end < 24 * 60 && entry.end > entry.start && <span className="block text-[10px] font-normal text-[var(--text-soft)]">até {fmtMin(entry.end)}</span>}
                    </div>
                    <div className="flex flex-col items-center pt-1">
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-4 ring-[var(--bg-elev)]"
                        style={{ background: entry.tone === 'routine' ? 'var(--accent)' : 'var(--info)' }}
                        aria-hidden="true"
                      />
                      {idx < timeline.length - 1 && <span className="mt-1 h-full min-h-[26px] w-px flex-1 bg-[var(--border)]" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0 pb-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{entry.title}</p>
                        {isNow && <span className="badge badge-ok">Agora</span>}
                        {entry.tone === 'routine' && statusLabel && (
                          <span className={cn('badge', entry.status === 'done' ? 'badge-ok' : entry.status === 'skipped' ? 'badge-neutral' : 'badge-warn')}>{statusLabel}</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">{entry.subtitle}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="section-title">Prioridades</p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Depois do foco</h2>
            </div>
            <Link to="/tarefas" className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] hover:underline">
              Ver tarefas <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {otherPriorities.length === 0 ? (
            <div className="card flex items-start gap-3 p-5 text-sm leading-6 text-[var(--text-muted)]">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-muted)] text-[var(--accent)]"><Check className="h-4 w-4" aria-hidden="true" /></span>
              <p>{focus ? 'Só essa prioridade no momento. Menos é mais.' : 'Sem prioridades pendentes. Tudo o que aparecer aqui será algo que merece atenção.'}</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {otherPriorities.map((t) => <PriorityRow key={t.id} task={t} today={today} onToggle={async () => { await toggleTask(t.id); }} />)}
            </div>
          )}
        </section>
      </div>
      )}

      {/* ------------------------------ Prazos + Módulos --------------------- */}
      {widgetVisible('deadlines') && (
      <div style={widgetStyle('deadlines')} className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
        <section className="card p-5 md:p-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="section-title">Trabalhos</p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Próximos prazos</h2>
            </div>
            <Link to="/trabalhos" className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] hover:underline">
              Ver trabalhos <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {pendingAssignments.length === 0 ? (
            <div className="empty-state mt-4">
              <div className="empty-icon"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" /></div>
              <p className="text-sm font-medium">Nenhum trabalho pendente</p>
              <p className="mt-1 max-w-sm text-sm leading-6 text-[var(--text-muted)]">Cadastre entregas e divida em etapas pequenas para acompanhar o progresso.</p>
              <Link to="/trabalhos" className="btn-secondary mt-3">Abrir trabalhos</Link>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {pendingAssignments.slice(0, 4).map((a) => {
                const overdue = isAssignmentOverdue(a, today);
                const doneSteps = a.steps.filter((s) => s.completed).length;
                const pct = a.steps.length > 0 ? Math.round((doneSteps / a.steps.length) * 100) : 0;
                return (
                  <Link key={a.id} to="/trabalhos" className="block rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 transition-all hover:border-[var(--border-strong)] hover:bg-[var(--bg-muted)]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{a.title}</p>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {a.dueDate ? `Prazo ${formatDateBR(a.dueDate)}` : 'Sem prazo'}
                          {a.steps.length > 0 ? ` · ${doneSteps}/${a.steps.length} etapas` : ''}
                        </p>
                      </div>
                      {overdue ? <span className="badge badge-danger shrink-0">Atrasado</span> : a.dueDate === today ? <span className="badge badge-warn shrink-0">Hoje</span> : null}
                    </div>
                    {a.steps.length > 0 && <div className="progress mt-2.5 !h-1.5"><span style={{ width: `${pct}%` }} /></div>}
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="card p-5 md:p-6">
          <div>
            <p className="section-title">Sua rotina</p>
            <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.01em]">Atalhos do modo {LIFE_MODE_LABEL[lifeMode].toLowerCase()}</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {modeTiles.map((t) => <ModuleTile key={t.to} to={t.to} icon={t.icon} label={t.label} hint={t.hint} />)}
          </div>
          <Link to="/menu" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline">
            Personalizar menu e ver todos os módulos <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      </div>
      )}
    </div>
  );
}

function fmtMin(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function capitalize(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

/* ------------------------------- Subcomponentes ------------------------------ */

function KpiCard({ to, icon: Icon, label, value, hint, progress, tone = 'default', smallValue }: {
  to: string; icon: typeof ListChecks; label: string; value: string; hint: string;
  progress?: number; tone?: 'default' | 'ok' | 'warn' | 'danger'; smallValue?: boolean;
}) {
  const toneClass = tone === 'danger' ? 'text-[var(--danger)]' : tone === 'warn' ? 'text-[var(--warn)]' : tone === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--text)]';
  const iconTone = tone === 'danger'
    ? 'bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]'
    : tone === 'warn'
      ? 'bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-[var(--warn)]'
      : 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent)]';
  return (
    <Link to={to} className="card-interactive group flex flex-col p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="kpi-label">{label}</p>
        <span className={cn('flex h-9 w-9 items-center justify-center rounded-[12px] transition-transform duration-200 group-hover:scale-[1.06]', iconTone)}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className={cn('kpi-value tabular', smallValue && '!text-[20px] md:!text-[22px]', toneClass)}>{value}</p>
      <p className="mt-1.5 line-clamp-1 text-xs text-[var(--text-muted)]">{hint}</p>
      {progress !== undefined && (
        <div className="progress mt-3 !h-1.5"><span style={{ width: `${progress}%` }} /></div>
      )}
    </Link>
  );
}

function ProgressRing({ pct, size = 72, label }: { pct: number; size?: number; label: string }) {
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="relative shrink-0"
      role="img"
      aria-label={label}
      title={label}
    >
      <svg className="progress-ring -rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--ring-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--accent)" strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[15px] font-semibold tabular leading-none">{clamped}%</span>
        <span className="mt-0.5 text-[9px] uppercase tracking-[0.08em] text-[var(--text-soft)]">hoje</span>
      </span>
    </div>
  );
}

function MiniStat({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'ok' | 'danger' }) {
  const cls = tone === 'ok' ? 'text-[var(--ok)]' : tone === 'danger' ? 'text-[var(--danger)]' : 'text-[var(--text)]';
  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
      <p className={cn('text-lg font-semibold tabular leading-none', cls)}>{value}</p>
      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">{label}</p>
    </div>
  );
}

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

function QuickTile({ to, icon: Icon, label, value, hint, tone = 'default', smallValue }: {
  to: string; icon: typeof ListChecks; label: string; value: string; hint: string; tone?: 'default' | 'ok' | 'danger'; smallValue?: boolean;
}) {
  return (
    <Link to={to} className="quick-tile group">
      <div className="flex items-center justify-between gap-2">
        <span className="quick-tile-icon"><Icon className="h-4 w-4" aria-hidden="true" /></span>
        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-soft)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" aria-hidden="true" />
      </div>
      <p className="mt-3 text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p className={cn('mt-0.5 font-semibold tabular tracking-[-0.02em]', smallValue ? 'text-[19px] md:text-[21px]' : 'text-[24px] md:text-[27px]', tone === 'ok' && 'text-[var(--ok)]', tone === 'danger' && 'text-[var(--danger)]')}>{value}</p>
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
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Preciso da sua atenção</h2>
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
          Sem tarefas atrasadas, conflitos de horário ou hábitos em queda agora. Se algo mudar, aparece aqui — sem alarmismo.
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
          + {hidden} {hidden === 1 ? 'outro ponto' : 'outros pontos'} — toque em "Ver todos" para expandir.
        </div>
      )}
    </section>
  );
}
