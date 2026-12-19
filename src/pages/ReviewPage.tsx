import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, History, RefreshCw, TriangleAlert } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useHabitStore } from '@/stores/habitStore';
import { useProjectStore } from '@/stores/projectStore';
import { buildDailyReview, buildWeeklyReview, weekRange } from '@/services/review';
import { logActivity } from '@/services/history';
import { addDaysISO } from '@/services/smartPlanner';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { PageHeader } from '@/components/ui';

type Tab = 'daily' | 'weekly';

export function ReviewPage() {
  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const loadEvents = useEventStore((s) => s.loadRange);
  const assignments = useAssignmentStore((s) => s.assignments);
  const subjects = useAcademicsStore((s) => s.subjects);
  const habits = useHabitStore((s) => s.habits);
  const projects = useProjectStore((s) => s.projects);
  const loadAssignments = useAssignmentStore((s) => s.load);
  const loadSubjects = useAcademicsStore((s) => s.load);
  const loadHabits = useHabitStore((s) => s.load);
  const loadProjects = useProjectStore((s) => s.load);

  const today = todayISO();
  const [tab, setTab] = useState<Tab>('daily');
  const [dailyDate, setDailyDate] = useState(today);
  const [weekOffset, setWeekOffset] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const week = useMemo(() => weekRange(addDaysISO(today, weekOffset * 7)), [today, weekOffset]);
  const reviewEnd = tab === 'daily' ? addDaysISO(dailyDate, 7) : addDaysISO(week.to, 3);
  const reviewStart = tab === 'daily' ? dailyDate : week.from;

  useEffect(() => {
    void Promise.allSettled([
      loadAssignments(), loadSubjects(), loadHabits(), loadProjects(),
      loadEvents(reviewStart, reviewEnd),
    ]);
  }, [reviewStart, reviewEnd, loadAssignments, loadSubjects, loadHabits, loadProjects, loadEvents]);

  const daily = useMemo(
    () => (tab === 'daily' ? buildDailyReview({ date: dailyDate, tasks, events, assignments }) : null),
    [tab, dailyDate, tasks, events, assignments],
  );
  const weekly = useMemo(
    () => (tab === 'weekly' ? buildWeeklyReview({ from: week.from, to: week.to, today, tasks, assignments, subjects, habits, projects }) : null),
    [tab, week.from, week.to, today, tasks, assignments, subjects, habits, projects],
  );

  const saveToHistory = async () => {
    if (tab === 'daily' && daily) {
      await logActivity('review', null, 'daily', `Revisão diária ${formatDateBR(daily.date)}: ${daily.summary.join(' ')}`);
    } else if (weekly) {
      await logActivity('review', null, 'weekly', `Revisão semanal ${formatDateBR(weekly.from)}–${formatDateBR(weekly.to)}: ${weekly.summary.join(' ')}`);
    }
    setFeedback('Revisão registrada no histórico desta sessão.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Revisão"
        title="Revisão diária e semanal"
        description="Um momento curto para olhar o que foi feito, o que ficou pendente e preparar o próximo passo — usando apenas dados reais do aplicativo."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented" role="tablist" aria-label="Tipo de revisão">
          <button role="tab" aria-selected={tab === 'daily'} className={tab === 'daily' ? 'is-active' : ''} onClick={() => { setTab('daily'); setFeedback(null); }}>
            <CalendarCheck className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Diária
          </button>
          <button role="tab" aria-selected={tab === 'weekly'} className={tab === 'weekly' ? 'is-active' : ''} onClick={() => { setTab('weekly'); setFeedback(null); }}>
            <CalendarDays className="mr-1.5 inline h-4 w-4" aria-hidden="true" /> Semanal
          </button>
        </div>

        {tab === 'daily' ? (
          <div className="flex flex-1 flex-wrap items-center gap-1.5 sm:flex-none sm:gap-2">
            <button className="icon-btn" onClick={() => setDailyDate(addDaysISO(dailyDate, -1))} aria-label="Dia anterior"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <input type="date" className="input !min-h-10 !w-auto min-w-0 flex-1 text-sm sm:w-[150px] sm:flex-none" value={dailyDate} onChange={(e) => { if (e.target.value) setDailyDate(e.target.value); }} aria-label="Data da revisão diária" />
            <button className="icon-btn" onClick={() => setDailyDate(addDaysISO(dailyDate, 1))} aria-label="Próximo dia"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            <button className="btn-secondary !min-h-10 !px-3 text-xs" onClick={() => setDailyDate(today)}>Hoje</button>
          </div>
        ) : (
          <div className="flex flex-1 flex-wrap items-center gap-1.5 sm:flex-none sm:gap-2">
            <button className="icon-btn" onClick={() => setWeekOffset((w) => w - 1)} aria-label="Semana anterior"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <span className="text-[13px] font-medium tabular">{formatDateBR(week.from)} – {formatDateBR(week.to)}</span>
            <button className="icon-btn" onClick={() => setWeekOffset((w) => w + 1)} aria-label="Próxima semana"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            {weekOffset !== 0 && <button className="btn-secondary !min-h-10 !px-3 text-xs" onClick={() => setWeekOffset(0)}>Semana atual</button>}
          </div>
        )}
      </div>

      {tab === 'daily' && daily && (
        <>
          <section className="card p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex"><ClipboardList className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <p className="section-title">Resumo do dia</p>
                <h2 className="mt-1 text-lg font-semibold">{formatDateBR(daily.date)}</h2>
                <ul className="mt-2 space-y-1 text-sm leading-6 text-[var(--text-muted)]">
                  {daily.summary.map((line, i) => <li key={i} className="flex gap-2"><span aria-hidden="true">•</span><span>{line}</span></li>)}
                </ul>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-primary !min-h-10" onClick={() => void saveToHistory()}><History className="h-4 w-4" aria-hidden="true" /> Registrar revisão no histórico</button>
              <Link to="/planejamento" className="btn-secondary !min-h-10"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Preparar o dia seguinte</Link>
            </div>
            {feedback && <p className="mt-3 text-sm text-[var(--ok)]" role="status">{feedback}</p>}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <ReviewList title={`Concluídas no dia (${daily.completedToday.length})`} empty="Nenhuma tarefa concluída neste dia." tone="ok">
              {daily.completedToday.map((t) => (
                <li key={t.id} className="flex items-start gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ok)]" aria-hidden="true" /><span className="break-words">{t.title}</span></li>
              ))}
            </ReviewList>

            <ReviewList title={`Ainda para o dia (${daily.pendingToday.length})`} empty="Nada pendente para este dia.">
              {daily.pendingToday.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 text-sm">
                  <span className="break-words">{t.title}{t.dueTime ? <span className="text-[var(--text-muted)]"> · {t.dueTime.slice(0, 5)}</span> : null}</span>
                  <Link to="/tarefas" className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline">Abrir</Link>
                </li>
              ))}
            </ReviewList>

            <ReviewList title={`Atrasadas (${daily.overdue.length})`} empty="Nenhuma tarefa atrasada." tone={daily.overdue.length > 0 ? 'danger' : undefined}>
              {daily.overdue.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 text-sm">
                  <span className="break-words">{t.title} <span className="text-xs text-[var(--danger)]">· prazo {formatDateBR(t.dueDate ?? '')}</span></span>
                  <Link to="/tarefas" className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline">Decidir</Link>
                </li>
              ))}
            </ReviewList>

            <ReviewList title={`Adiadas (${daily.postponed.length})`} empty="Nenhuma atividade foi adiada." tone={daily.postponed.length > 0 ? 'warn' : undefined}>
              {daily.postponed.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 text-sm">
                  <span className="break-words">{t.title} <span className="text-xs text-[var(--text-muted)]">· adiada {t.postponeCount}x{t.dueDate ? ` · prazo ${formatDateBR(t.dueDate)}` : ''}</span></span>
                  <Link to="/tarefas" className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline">Abrir</Link>
                </li>
              ))}
            </ReviewList>

            <ReviewList title={`Amanhã (${daily.tomorrowTasks.length} tarefa${daily.tomorrowTasks.length === 1 ? '' : 's'})`} empty="Nenhuma tarefa com prazo para amanhã.">
              {daily.tomorrowTasks.map((t) => (
                <li key={t.id} className="text-sm">{t.title}{t.dueTime ? <span className="text-[var(--text-muted)]"> · {t.dueTime.slice(0, 5)}</span> : null}</li>
              ))}
            </ReviewList>

            <ReviewList title={`Próximos compromissos (${daily.nextEvents.length})`} empty="Nenhum compromisso nos próximos dias.">
              {daily.nextEvents.map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-2 text-sm">
                  <span className="break-words">{e.title} <span className="text-xs text-[var(--text-muted)]">· {formatDateBR(e.startDate)}{e.startTime ? ` ${e.startTime.slice(0, 5)}` : ''}</span></span>
                  <Link to="/agenda" className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline">Agenda</Link>
                </li>
              ))}
            </ReviewList>
          </div>
        </>
      )}

      {tab === 'weekly' && weekly && (
        <>
          <section className="card p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--accent-muted)] text-[var(--accent)] sm:flex"><CalendarDays className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <p className="section-title">Resumo da semana</p>
                <h2 className="mt-1 text-lg font-semibold">{formatDateBR(weekly.from)} – {formatDateBR(weekly.to)}</h2>
                <ul className="mt-2 space-y-1 text-sm leading-6 text-[var(--text-muted)]">
                  {weekly.summary.map((line, i) => <li key={i} className="flex gap-2"><span aria-hidden="true">•</span><span>{line}</span></li>)}
                </ul>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-primary !min-h-10" onClick={() => void saveToHistory()}><History className="h-4 w-4" aria-hidden="true" /> Registrar revisão no histórico</button>
              <Link to="/relatorios" className="btn-secondary !min-h-10">Ver relatórios completos</Link>
            </div>
            {feedback && <p className="mt-3 text-sm text-[var(--ok)]" role="status">{feedback}</p>}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <ReviewList title={`Concluídas no período (${weekly.completed.length})`} empty="Nenhuma tarefa concluída neste período." tone="ok">
              {weekly.completed.slice(0, 20).map((t) => <li key={t.id} className="break-words text-sm">{t.title}</li>)}
              {weekly.completed.length > 20 && <li className="text-xs text-[var(--text-muted)]">… e mais {weekly.completed.length - 20}.</li>}
            </ReviewList>

            <ReviewList title={`Não concluídas até o fim do período (${weekly.stillOpen.length})`} empty="Nenhuma pendência com prazo até o fim do período." tone={weekly.stillOpen.length > 0 ? 'warn' : undefined}>
              {weekly.stillOpen.slice(0, 20).map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-2 text-sm">
                  <span className="break-words">{t.title} <span className="text-xs text-[var(--text-muted)]">· {formatDateBR(t.dueDate ?? '')}</span></span>
                  <Link to="/tarefas" className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline">Abrir</Link>
                </li>
              ))}
            </ReviewList>

            <ReviewList title={`Disciplinas com pendências (${weekly.pendingBySubject.length})`} empty="Nenhum trabalho pendente por disciplina.">
              {weekly.pendingBySubject.map((p) => (
                <li key={p.subject} className="flex items-center justify-between gap-2 text-sm">
                  <span className="break-words">{p.subject}</span>
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">{p.count} pendente(s){p.overdue > 0 ? ` · ${p.overdue} atrasado(s)` : ''}</span>
                </li>
              ))}
            </ReviewList>

            <ReviewList title={`Disciplinas pedindo atenção (${weekly.subjectAlerts.length})`} empty="Nenhuma disciplina em alerta com os dados atuais." tone={weekly.subjectAlerts.length > 0 ? 'warn' : undefined}>
              {weekly.subjectAlerts.map((s) => (
                <li key={s.subjectId} className="flex items-start gap-2 text-sm"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]" aria-hidden="true" /><span><span className="font-medium">{s.name}</span> — {s.reason}</span></li>
              ))}
            </ReviewList>

            <ReviewList title="Hábitos no período" empty="Nenhum hábito ativo.">
              {weekly.habitEvolution.map((h) => (
                <li key={h.habitId} className="text-sm">
                  <div className="flex items-center justify-between gap-2"><span className="break-words">{h.name}</span><span className="shrink-0 text-xs tabular text-[var(--text-muted)]">{h.done}/{h.scheduled} · {h.pct ?? '—'}%</span></div>
                  <div className="progress mt-1"><div className="progress-bar" style={{ width: `${h.pct ?? 0}%` }} /></div>
                </li>
              ))}
            </ReviewList>

            <ReviewList title={`Projetos ativos (${weekly.activeProjects.length})`} empty="Nenhum projeto ativo.">
              {weekly.activeProjects.map((p) => (
                <li key={p.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2"><Link to="/projetos" className="break-words font-medium text-[var(--accent)] hover:underline">{p.name}</Link><span className="shrink-0 text-xs tabular text-[var(--text-muted)]">{p.pct}%{p.dueDate ? ` · ${formatDateBR(p.dueDate)}` : ''}</span></div>
                  <div className="progress mt-1"><div className="progress-bar" style={{ width: `${p.pct}%` }} /></div>
                </li>
              ))}
            </ReviewList>
          </div>

          <section className="card p-5 md:p-6">
            <p className="section-title">Prioridades sugeridas para a próxima semana</p>
            <h2 className="mt-1 text-lg font-semibold">Por onde começar</h2>
            {weekly.topPriorities.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--text-muted)]">Nenhuma tarefa pendente no momento.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {weekly.topPriorities.map((p, i) => (
                  <li key={p.taskId} className="card-flat p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium"><span className="mr-1.5 text-[var(--text-muted)] tabular">{i + 1}.</span>{p.title}</p>
                      <span className="badge badge-neutral shrink-0">score {p.score}</span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Por quê: {p.reasons.join('; ')}.</p>
                    <p className="mt-1 text-xs font-medium text-[var(--text)]">Próximo passo: {p.nextAction}.</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function ReviewList({ title, empty, tone, children }: { title: string; empty: string; tone?: 'ok' | 'warn' | 'danger'; children?: React.ReactNode }) {
  const items = Array.isArray(children) ? children.flat().filter(Boolean) : children ? [children] : [];
  const hasItems = items.length > 0 && !(Array.isArray(children) && children.length === 0);
  return (
    <section className="card p-5">
      <h2 className={cn('text-sm font-semibold', tone === 'danger' && 'text-[var(--danger)]', tone === 'warn' && 'text-[var(--warn)]', tone === 'ok' && 'text-[var(--ok)]')}>{title}</h2>
      {hasItems ? <ul className="mt-2.5 space-y-2">{children}</ul> : <p className="mt-2 text-sm text-[var(--text-muted)]">{empty}</p>}
    </section>
  );
}
