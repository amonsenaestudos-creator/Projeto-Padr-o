import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BookOpen, CalendarDays, FileText, Focus, FolderKanban, Keyboard, ListChecks, Moon, Music2, Plus, Search,
  Sparkles, Sun, Terminal, Wallet,
} from 'lucide-react';
import { Modal } from '@/components/ui';
import { MENU_ITEMS } from '@/config/navItems';
import { useRecentPages } from '@/hooks/useRecentPages';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useHabitStore } from '@/stores/habitStore';
import { useAppStore } from '@/stores/appStore';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { isScheduledOn } from '@/services/habits';
import { addDaysISO } from '@/services/smartPlanner';
import { cn, formatDateBR, todayISO } from '@/utils/date';

interface QuickAction {
  id: string;
  label: string;
  hint: string;
  icon: typeof Plus;
  run: () => void;
  primary?: boolean;
}

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SIDE_NAV = [
  { to: '/', label: 'Meu dia', icon: CalendarDays },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/projetos', label: 'Projetos', icon: FolderKanban },
  { to: '/anotacoes', label: 'Anotações', icon: FileText },
  { to: '/biblioteca', label: 'Biblioteca', icon: BookOpen },
  { to: '/musica', label: 'Música', icon: Music2 },
  { to: '/financas', label: 'Finanças', icon: Wallet },
];

/**
 * Modo computador: espaço de trabalho em três colunas (inspirado em Notion e
 * Obsidian). Trilho esquerdo de espaços, centro com o dia e o quadro de
 * tarefas, direita com pulso, compromissos e atalhos. Tudo vem dos dados reais.
 */
export function CommandCenter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { recent } = useRecentPages(location.pathname);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const habits = useHabitStore((s) => s.habits);
  const today = todayISO();

  useEffect(() => {
    if (!open) return;
    void Promise.allSettled([
      useTaskStore.getState().load(),
      useEventStore.getState().loadRange(addDaysISO(today, -1), addDaysISO(today, 14)),
      useHabitStore.getState().load(),
    ]);
  }, [open, today]);

  const pulse = useMemo(() => {
    const pending = tasks.filter(isTaskPending);
    return {
      todayTasks: pending.filter((t) => t.dueDate === today).length,
      overdue: pending.filter((t) => isTaskOverdue(t, today)).length,
      events: events.filter((e) => e.startDate === today).length,
      habitsDue: habits.filter((h) => h.active && isScheduledOn(h, today)).length,
      habitsDone: habits.filter((h) => h.active && isScheduledOn(h, today) && h.logs.some((l) => l.completed && l.date === today)).length,
    };
  }, [tasks, events, habits, today]);

  const go = (to: string) => { onClose(); navigate(to); };
  const fire = (event: string, detail?: unknown) => { onClose(); window.dispatchEvent(new CustomEvent(event, { detail })); };

  const actions: QuickAction[] = [
    { id: 'ask', label: 'Perguntar ao ORBE', hint: 'Ctrl+Shift+A', icon: Sparkles, run: () => fire('assistant:open'), primary: true },
    { id: 'task', label: 'Nova tarefa', hint: 'N', icon: Plus, run: () => fire('quick-add:open') },
    { id: 'search', label: 'Busca global', hint: 'Ctrl+K', icon: Search, run: () => fire('search:open') },
    { id: 'note', label: 'Anotações', hint: 'Mesa de escrita', icon: FileText, run: () => go('/anotacoes') },
    { id: 'agenda', label: 'Agenda', hint: 'Compromissos', icon: CalendarDays, run: () => go('/agenda') },
    { id: 'tasks', label: 'Tarefas', hint: 'Pendências e prazos', icon: ListChecks, run: () => go('/tarefas') },
    { id: 'finance', label: 'Finanças', hint: 'Gastos e metas', icon: Wallet, run: () => go('/financas') },
    { id: 'focus', label: 'Modo foco', hint: 'F', icon: Focus, run: () => fire('focus:toggle') },
    { id: 'theme', label: theme === 'dark' ? 'Tema claro' : 'Tema escuro', hint: 'Alternar', icon: theme === 'dark' ? Sun : Moon, run: () => toggleTheme() },
    { id: 'shortcuts', label: 'Atalhos', hint: '?', icon: Keyboard, run: () => fire('shortcuts:open') },
    { id: 'terminal', label: 'Terminal retrô', hint: 'Easter egg', icon: Terminal, run: () => fire('terminal:open') },
  ];

  const board = useMemo(() => {
    const pending = tasks.filter(isTaskPending);
    const late = pending.filter((task) => isTaskOverdue(task, today));
    const dueToday = pending.filter((task) => task.dueDate === today && !isTaskOverdue(task, today));
    const next = pending
      .filter((task) => !task.dueDate || (task.dueDate > today && task.dueDate <= addDaysISO(today, 7)))
      .slice(0, 6);
    return { late, dueToday, next };
  }, [tasks, today]);

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const date = addDaysISO(today, i);
    const due = tasks.filter((t) => isTaskPending(t) && t.dueDate === date).length;
    const evs = events.filter((e) => e.startDate === date).length;
    return { date, due, events: evs, weekday: WEEKDAY_SHORT[new Date(`${date}T00:00:00`).getDay()] ?? '' };
  }), [tasks, events, today]);

  const upcomingEvents = useMemo(() => events
    .filter((e) => e.startDate >= today)
    .slice()
    .sort((a, b) => `${a.startDate} ${a.startTime ?? '99:99'}`.localeCompare(`${b.startDate} ${b.startTime ?? '99:99'}`))
    .slice(0, 4), [events, today]);

  const currentPage = MENU_ITEMS.find((item) => item.to === location.pathname);
  const recentPages = recent
    .map((to) => MENU_ITEMS.find((item) => item.to === to))
    .filter((item): item is (typeof MENU_ITEMS)[number] => Boolean(item))
    .slice(0, 5);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Modo computador"
      description="Seu espaço de trabalho: espaços à esquerda, dia e tarefas no centro, pulso e compromissos à direita."
      wide
    >
      <div className="desk-shell">
        <aside className="desk-rail" aria-label="Espaços do ORBE">
          <div className="desk-brand">
            <span className="desk-brand-mark" aria-hidden="true">O</span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold">Meu ORBE</p>
              <p className="truncate text-[10.5px] text-[var(--text-soft)]">espaço de trabalho</p>
            </div>
          </div>
          <p className="desk-rail-label">Espaços</p>
          <nav className="desk-nav">
            {SIDE_NAV.map((item) => {
              const active = location.pathname === item.to;
              return (
                <button key={item.to} type="button" onClick={() => go(item.to)} className={cn('desk-nav-item', active && 'is-active')} aria-current={active ? 'page' : undefined}>
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
          <p className="desk-rail-label">Continuar</p>
          <nav className="desk-nav">
            {recentPages.length === 0 ? (
              <p className="px-2 py-1 text-[11px] leading-4 text-[var(--text-soft)]">As áreas que você abrir aparecem aqui.</p>
            ) : recentPages.map((item) => (
              <button key={item.to} type="button" onClick={() => go(item.to)} className="desk-nav-item">
                <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.title}</span>
              </button>
            ))}
          </nav>
          <div className="desk-rail-foot">
            <button type="button" className="desk-nav-item" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
              <span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
            </button>
            <button type="button" className="desk-nav-item" onClick={() => fire('shortcuts:open')}>
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              <span>Atalhos</span>
            </button>
          </div>
        </aside>

        <div className="desk-main">
          <div className="command-workspace" aria-label="Área atual">
            <div className="command-breadcrumb">
              <span className="command-breadcrumb-home">ORBE</span>
              <span aria-hidden="true">/</span>
              <span className="command-breadcrumb-current">{currentPage?.title ?? 'Meu dia'}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="command-cta" onClick={() => fire('quick-add:open')}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Novo
              </button>
              <button type="button" className="command-ghost" onClick={() => fire('search:open')}>
                <Search className="h-3.5 w-3.5" aria-hidden="true" /> Buscar
              </button>
            </div>
          </div>

          <section className="desk-week" aria-label="Próximos sete dias">
            {week.map((day) => {
              const isToday = day.date === today;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => go('/agenda')}
                  className={cn('desk-day', isToday && 'is-today')}
                  aria-label={`${formatDateBR(day.date)}: ${day.due} tarefa(s), ${day.events} compromisso(s)`}
                >
                  <span className="desk-day-name">{day.weekday}</span>
                  <span className="desk-day-num tabular">{Number(day.date.slice(8, 10))}</span>
                  <span className="desk-day-dots" aria-hidden="true">
                    {Array.from({ length: Math.min(3, day.due) }, (_, i) => <i key={`t${i}`} className="is-task" />)}
                    {Array.from({ length: Math.min(2, day.events) }, (_, i) => <i key={`e${i}`} className="is-event" />)}
                  </span>
                </button>
              );
            })}
          </section>

          <section aria-label="Ações rápidas" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {actions.map((action) => (
              <button key={action.id} type="button" onClick={action.run} className={cn('command-tile', action.primary && 'command-tile-primary')}>
                <span className="command-tile-icon"><action.icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                <span className="min-w-0 text-left">
                  <span className="block truncate text-[13px] font-semibold">{action.label}</span>
                  <span className="block truncate text-[11px] text-[var(--text-muted)]">{action.hint}</span>
                </span>
              </button>
            ))}
          </section>

          <section aria-label="Quadro de tarefas" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Quadro da semana</h3>
              <button type="button" className="text-[11px] font-medium text-[var(--accent)] hover:underline" onClick={() => go('/tarefas')}>Abrir tarefas</button>
            </div>
            <div className="command-board">
              {([
                { tone: 'late', title: 'Atrasadas', items: board.late, empty: 'Nada atrasado.' },
                { tone: 'today', title: 'Hoje', items: board.dueToday, empty: 'Nada para hoje.' },
                { tone: 'next', title: 'Próximos 7 dias', items: board.next, empty: 'Semana livre.' },
              ] as const).map((column) => (
                <div key={column.tone} className="command-board-col" data-tone={column.tone}>
                  <div className="command-board-head">
                    <span className="command-board-title"><span className="command-board-dot" aria-hidden="true" />{column.title}</span>
                    <span className="command-board-count">{column.items.length}</span>
                  </div>
                  {column.items.length === 0
                    ? <p className="command-board-empty">{column.empty}</p>
                    : column.items.slice(0, 4).map((task) => (
                      <button key={task.id} type="button" className="command-board-card" onClick={() => go('/tarefas')}>
                        <span className="line-clamp-2">{task.title}</span>
                      </button>
                    ))}
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="desk-side" aria-label="Pulso e compromissos">
          <section aria-label="Pulso de hoje" className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => go('/tarefas')} className="command-stat">
              <span className="command-stat-label">Hoje</span>
              <span className="command-stat-value tabular">{pulse.todayTasks}</span>
              <span className="command-stat-hint">{pulse.overdue > 0 ? `${pulse.overdue} atrasada(s)` : 'Nenhuma atrasada'}</span>
            </button>
            <button type="button" onClick={() => go('/agenda')} className="command-stat">
              <span className="command-stat-label">Compromissos</span>
              <span className="command-stat-value tabular">{pulse.events}</span>
              <span className="command-stat-hint">Agenda do dia</span>
            </button>
            <button type="button" onClick={() => go('/habitos')} className="command-stat">
              <span className="command-stat-label">Hábitos</span>
              <span className="command-stat-value tabular">{pulse.habitsDone}/{pulse.habitsDue}</span>
              <span className="command-stat-hint">Feitos / programados</span>
            </button>
          </section>

          <section className="desk-card" aria-label="Próximos compromissos">
            <div className="flex items-center justify-between gap-2">
              <h3 className="desk-card-title">Próximos compromissos</h3>
              <button type="button" className="text-[11px] font-medium text-[var(--accent)] hover:underline" onClick={() => go('/agenda')}>Ver agenda</button>
            </div>
            {upcomingEvents.length === 0 ? (
              <p className="mt-2 text-[12px] leading-5 text-[var(--text-muted)]">Nada marcado nos próximos dias.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {upcomingEvents.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => go('/agenda')} className="desk-event">
                      <span className="desk-event-date tabular">{item.startDate === today ? 'Hoje' : formatDateBR(item.startDate).slice(0, 5)}</span>
                      <span className="min-w-0 flex-1 truncate text-left text-[12.5px] font-medium">{item.title}</span>
                      {item.startTime && <span className="text-[11px] text-[var(--text-soft)] tabular">{item.startTime}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="desk-card" aria-label="Pular para">
            <h3 className="desk-card-title">Atalhos de navegação</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[['G', 'H', 'Meu dia'], ['G', 'T', 'Tarefas'], ['G', 'A', 'Agenda'], ['G', 'N', 'Anotações'], ['G', 'F', 'Finanças'], ['G', 'C', 'Caixa'], ['G', 'R', 'Revisão']].map(([first, second, label]) => (
                <span key={label} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">
                  <kbd className="rounded border border-[var(--border)] bg-[var(--bg-elev)] px-1 text-[10px] font-semibold text-[var(--text)]">{first}</kbd>
                  <kbd className="rounded border border-[var(--border)] bg-[var(--bg-elev)] px-1 text-[10px] font-semibold text-[var(--text)]">{second}</kbd>
                  {label}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[11.5px] leading-5 text-[var(--text-muted)]">
              Digite <code className="md-inline-code">&gt;</code> + comando na paleta (Ctrl+K) para executar ações como “modo foco”, “terminal retrô” ou “atalhos”. Pressione <kbd className="rounded border border-[var(--border)] bg-[var(--bg-muted)] px-1 text-[10px]">Esc</kbd> para voltar.
            </p>
          </section>

          {recentPages.length > 0 && (
            <section className="desk-card" aria-label="Áreas recentes">
              <h3 className="desk-card-title">Continuar de onde parou</h3>
              <ul className="mt-2 space-y-1">
                {recentPages.slice(0, 3).map((item) => (
                  <li key={item.to}>
                    <button type="button" onClick={() => go(item.to)} className="command-link">
                      <item.icon className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-left text-[12.5px] font-medium">{item.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </Modal>
  );
}
