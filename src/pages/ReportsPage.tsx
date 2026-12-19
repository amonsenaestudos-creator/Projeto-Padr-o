import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useHabitStore } from '@/stores/habitStore';
import { useWorkoutStore } from '@/stores/workoutStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useNoteStore } from '@/stores/noteStore';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { isAssignmentDone, isAssignmentOverdue } from '@/services/assignments';
import { academicStatus, computeAttendance, computeAverage } from '@/services/academics';
import { consistency } from '@/services/habits';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { PageHeader } from '@/components/ui';

const PERIODS = [7, 30, 90] as const;
type Period = typeof PERIODS[number];

function isoDaysAgo(days: number, from = todayISO()): string {
  const d = new Date(from + 'T00:00:00');
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const pctLabel = (v: number | null) => (v === null ? '—' : `${v}%`);

export function ReportsPage() {
  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const loadEvents = useEventStore((s) => s.loadRange);
  const assignments = useAssignmentStore((s) => s.assignments);
  const loadAssignments = useAssignmentStore((s) => s.load);
  const habits = useHabitStore((s) => s.habits);
  const loadHabits = useHabitStore((s) => s.load);
  const workouts = useWorkoutStore((s) => s.workouts);
  const workoutLogs = useWorkoutStore((s) => s.logs);
  const loadWorkouts = useWorkoutStore((s) => s.load);
  const subjects = useAcademicsStore((s) => s.subjects);
  const loadSubjects = useAcademicsStore((s) => s.load);
  const notes = useNoteStore((s) => s.notes);
  const loadNotes = useNoteStore((s) => s.load);

  const [period, setPeriod] = useState<Period>(30);
  const [loading, setLoading] = useState(true);
  const today = todayISO();

  useEffect(() => {
    let alive = true;
    (async () => {
      await Promise.all([
        loadEvents(isoDaysAgo(89), today), loadAssignments(), loadHabits(), loadWorkouts(), loadSubjects(), loadNotes(),
      ]);
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [today, loadEvents, loadAssignments, loadHabits, loadWorkouts, loadSubjects, loadNotes]);

  const from = isoDaysAgo(period - 1);

  const report = useMemo(() => {
    const completedInPeriod = tasks.filter((t) => t.status === 'completed' && (t.completedAt ?? t.updatedAt).slice(0, 10) >= from);
    const createdInPeriod = tasks.filter((t) => t.createdAt.slice(0, 10) >= from);
    const pendingTasks = tasks.filter(isTaskPending);
    const overdueTasks = tasks.filter((t) => isTaskOverdue(t, today));

    const pendingAssignments = assignments.filter((a) => !isAssignmentDone(a));
    const assignmentsDonePeriod = assignments.filter((a) => isAssignmentDone(a) && a.updatedAt.slice(0, 10) >= from);
    const assignmentsOverdue = assignments.filter((a) => isAssignmentOverdue(a, today));
    const assignmentsSoon = pendingAssignments.filter((a) => a.dueDate && a.dueDate >= today && a.dueDate <= isoDaysAgo(-7, today));

    const eventCount = events.filter((e) => e.startDate >= from && e.startDate <= today && e.type !== undefined).length;

    const subjectsWithAvg = subjects.map((s) => ({ subject: s, avg: computeAverage(s), attendance: computeAttendance(s) }));
    const validAvgs = subjectsWithAvg.filter((x) => x.avg.value !== null).map((x) => x.avg.value as number);
    const overallAvg = validAvgs.length > 0 ? validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length : null;
    const totals = subjectsWithAvg.reduce((acc, x) => {
      acc.present += x.attendance.present; acc.absent += x.attendance.absent; acc.justified += x.attendance.justified;
      return acc;
    }, { present: 0, absent: 0, justified: 0 });
    const attendancePct = totals.present + totals.absent > 0 ? Math.round((totals.present / (totals.present + totals.absent)) * 100) : null;
    const statusCounts = { ok: 0, attention: 0, urgent: 0, insufficient: 0 };
    for (const s of subjects) statusCounts[academicStatus(computeAverage(s).value, s.minGrade)]++;

    const activeHabits = habits.filter((h) => h.active);
    const habitRates = activeHabits.map((h) => ({ habit: h, rate: consistency(h) })).filter((x) => x.rate !== null) as { habit: typeof habits[number]; rate: number }[];
    const habitAvg = habitRates.length > 0 ? Math.round(habitRates.reduce((a, b) => a + b.rate, 0) / habitRates.length) : null;

    const logsPeriod = workoutLogs.filter((l) => l.date >= from && l.date <= today);
    const workoutMinutes = logsPeriod.reduce((sum, l) => sum + (l.durationMinutes ?? 0), 0);

    // Últimos 7 dias: tarefas concluídas por dia (para o gráfico)
    const last7 = Array.from({ length: 7 }, (_, i) => isoDaysAgo(6 - i));
    const completedByDay = last7.map((d) => ({ date: d, count: tasks.filter((t) => t.status === 'completed' && (t.completedAt ?? '').slice(0, 10) === d).length }));
    const maxDay = Math.max(1, ...completedByDay.map((d) => d.count));

    return {
      completedInPeriod, createdInPeriod, pendingTasks, overdueTasks,
      pendingAssignments, assignmentsDonePeriod, assignmentsOverdue, assignmentsSoon,
      eventCount, subjectsWithAvg, overallAvg, totals, attendancePct, statusCounts,
      activeHabits, habitRates, habitAvg, logsPeriod, workoutMinutes, completedByDay, maxDay,
    };
  }, [tasks, assignments, events, subjects, habits, workoutLogs, from, today]);

  if (loading) {
    return <div className="card p-6 text-sm text-[var(--text-muted)]">Preparando relatórios com seus dados locais...</div>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Acompanhamento"
        title="Relatórios"
        description="Uma leitura calma do que você fez. Sem cobrança, só clareza."
        actions={(
          <div className="flex gap-1.5" role="group" aria-label="Período do relatório">
            {PERIODS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPeriod(option)}
                className={cn('chip min-w-[70px] justify-center', period === option && 'chip-active')}
                aria-pressed={period === option}
              >
                {option} dias
              </button>
            ))}
          </div>
        )}
      />

      <p className="text-xs text-[var(--text-soft)]">Período: {formatDateBR(from)} a {formatDateBR(today)}</p>

      {/* Resumo principal */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <BigStat label="Tarefas concluídas" value={String(report.completedInPeriod.length)} hint={`${report.createdInPeriod.length} criadas no período`} tone="ok" />
        <BigStat label="Tarefas pendentes" value={String(report.pendingTasks.length)} hint={report.overdueTasks.length > 0 ? `${report.overdueTasks.length} passaram do prazo` : 'Nenhuma atrasada'} tone={report.overdueTasks.length > 0 ? 'warn' : 'default'} />
        <BigStat label="Trabalhos entregues" value={String(report.assignmentsDonePeriod.length)} hint={`${report.pendingAssignments.length} pendentes • ${report.assignmentsSoon.length} nos próximos 7 dias`} tone="ok" />
        <BigStat label="Hábitos (30 dias)" value={pctLabel(report.habitAvg)} hint={report.activeHabits.length > 0 ? `${report.activeHabits.length} hábitos ativos` : 'Cadastre um hábito para acompanhar'} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        {/* Tarefas por dia */}
        <section className="card p-5 md:p-6">
          <p className="section-title">Últimos 7 dias</p>
          <h2 className="mt-1.5 text-lg font-semibold">Tarefas concluídas por dia</h2>
          {report.completedInPeriod.length === 0 && report.completedByDay.every((d) => d.count === 0) ? (
            <EmptyLine text="Nenhuma tarefa concluída nos últimos 7 dias. Quando concluir, a evolução aparece aqui." />
          ) : (
            <>
              <div className="mt-6 flex h-40 items-end gap-2 sm:gap-3" role="img" aria-label="Gráfico de tarefas concluídas por dia nos últimos 7 dias">
                {report.completedByDay.map((d) => {
                  const height = d.count === 0 ? 4 : Math.max(12, Math.round((d.count / report.maxDay) * 100));
                  return (
                    <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                      <span className="text-xs font-medium text-[var(--text-muted)]">{d.count > 0 ? d.count : ''}</span>
                      <div className="w-full max-w-[46px] rounded-t-[8px] bg-[var(--accent)] transition-all duration-300" style={{ height: `${height}%`, opacity: d.count === 0 ? 0.18 : 0.9 }} title={`${formatDateBR(d.date)}: ${d.count}`} />
                      <span className="text-[11px] text-[var(--text-soft)]">{d.date.slice(8, 10)}/{d.date.slice(5, 7)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--border)] pt-4 text-sm">
                <span className="text-[var(--text-muted)]">Pendências agora: <span className="font-medium text-[var(--text)]">{report.pendingTasks.length}</span></span>
                <span className="text-[var(--text-muted)]">Atrasadas: <span className={cn('font-medium', report.overdueTasks.length > 0 ? 'text-[var(--danger)]' : 'text-[var(--text)]')}>{report.overdueTasks.length}</span></span>
                <Link to="/tarefas" className="font-medium text-[var(--accent)] hover:underline">Abrir tarefas</Link>
              </div>
            </>
          )}
        </section>

        {/* Estudos */}
        <section className="card p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="section-title">Acadêmico</p>
              <h2 className="mt-1.5 text-lg font-semibold">Estudos</h2>
            </div>
            <Link to="/estudos" className="text-sm font-medium text-[var(--accent)] hover:underline">Abrir</Link>
          </div>

          {report.subjectsWithAvg.length === 0 ? (
            <EmptyLine text="Nenhuma disciplina cadastrada. As médias e a frequência aparecerão aqui quando você cadastrar." />
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <MiniStat label="Média geral" value={report.overallAvg === null ? '—' : report.overallAvg.toFixed(1).replace('.', ',')} hint={report.overallAvg === null ? 'Sem notas lançadas' : `${report.subjectsWithAvg.filter((s) => s.avg.value !== null).length} disciplinas com nota`} />
                <MiniStat label="Frequência" value={pctLabel(report.attendancePct)} hint={report.attendancePct === null ? 'Sem presenças registradas' : `${report.totals.present} P • ${report.totals.absent} F • ${report.totals.justified} J`} />
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                <span className="badge badge-ok">{report.statusCounts.ok} em dia</span>
                <span className="badge badge-medium">{report.statusCounts.attention} atenção</span>
                {report.statusCounts.urgent > 0 && <span className="badge badge-danger">{report.statusCounts.urgent} urgente</span>}
                <span className="badge badge-neutral">{report.statusCounts.insufficient} sem dados</span>
              </div>

              <div className="mt-4 space-y-2.5">
                {report.subjectsWithAvg.slice(0, 6).map(({ subject, avg }) => (
                  <div key={subject.id}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: subject.color }} />
                        <span className="truncate font-medium text-[var(--text)]">{subject.name}</span>
                      </span>
                      <span className="shrink-0 text-[var(--text-muted)]">{avg.label}{avg.value !== null ? ` • mín. ${subject.minGrade.toFixed(1).replace('.', ',')}` : ''}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                      <div className="h-full rounded-full transition-all duration-300" style={{ width: `${avg.value === null ? 0 : Math.min(100, Math.round((avg.value / 10) * 100))}%`, background: subject.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Hábitos */}
        <section className="card p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="section-title">Rotina</p>
              <h2 className="mt-1.5 text-lg font-semibold">Hábitos</h2>
            </div>
            <Link to="/habitos" className="text-sm font-medium text-[var(--accent)] hover:underline">Abrir</Link>
          </div>
          {report.habitRates.length === 0 ? (
            <EmptyLine text="Ainda sem histórico suficiente. Marque hábitos por alguns dias para ver a consistência." />
          ) : (
            <div className="mt-4 space-y-3">
              {report.habitRates.slice().sort((a, b) => b.rate - a.rate).slice(0, 5).map(({ habit, rate }) => (
                <div key={habit.id}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[var(--text)]">{habit.name}</span>
                    <span className="shrink-0 text-[var(--text-muted)]">{rate}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${rate}%` }} />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-xs leading-5 text-[var(--text-muted)]">Consistência dos últimos 30 dias, considerando só os dias programados.</p>
            </div>
          )}
        </section>

        {/* Trabalhos */}
        <section className="card p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="section-title">Acadêmico</p>
              <h2 className="mt-1.5 text-lg font-semibold">Trabalhos</h2>
            </div>
            <Link to="/trabalhos" className="text-sm font-medium text-[var(--accent)] hover:underline">Abrir</Link>
          </div>
          {assignments.length === 0 ? (
            <EmptyLine text="Nenhum trabalho cadastrado. Cadastre entregas e acompanhe prazos aqui." />
          ) : (
            <div className="mt-4 space-y-3 text-sm">
              <ReportRow label="Pendentes" value={report.pendingAssignments.length} />
              <ReportRow label="Entregues no período" value={report.assignmentsDonePeriod.length} tone="ok" />
              <ReportRow label="Atrasados" value={report.assignmentsOverdue.length} tone={report.assignmentsOverdue.length > 0 ? 'danger' : 'default'} />
              <ReportRow label="Próximos 7 dias" value={report.assignmentsSoon.length} tone="warn" />
              {report.pendingAssignments.slice(0, 3).map((a) => (
                <div key={a.id} className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2 text-xs">
                  <p className="truncate font-medium">{a.title}</p>
                  <p className="mt-0.5 text-[var(--text-muted)]">
                    {a.dueDate ? `Prazo ${formatDateBR(a.dueDate)}` : 'Sem prazo'}
                    {a.steps.length > 0 ? ` • ${a.steps.filter((s) => s.completed).length}/${a.steps.length} etapas` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Treinos e eventos */}
        <section className="card p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="section-title">Rotina</p>
              <h2 className="mt-1.5 text-lg font-semibold">Treinos e agenda</h2>
            </div>
            <Link to="/treinos" className="text-sm font-medium text-[var(--accent)] hover:underline">Abrir</Link>
          </div>
          <div className="mt-4 space-y-3 text-sm">
            <ReportRow label="Sessões de treino no período" value={report.logsPeriod.length} />
            <ReportRow label="Minutos treinados" value={report.workoutMinutes} />
            <ReportRow label="Treinos cadastrados" value={workouts.length} />
            <ReportRow label="Eventos na agenda (período)" value={report.eventCount} />
            <ReportRow label="Anotações salvas" value={notes.length} />
          </div>
          {report.logsPeriod.length === 0 && (
            <p className="mt-4 text-xs leading-5 text-[var(--text-muted)]">Nenhuma sessão registrada neste período. Registre em Treinos quando fizer.</p>
          )}
        </section>
      </div>

      <div className="card p-5 text-xs leading-5 text-[var(--text-muted)]">
        Todos os números vêm apenas dos dados salvos neste dispositivo. Quando não há dados suficientes, o relatório mostra “—”. Nada é estimado nem inventado.
      </div>
    </div>
  );
}

function BigStat({ label, value, hint, tone = 'default' }: { label: string; value: string; hint: string; tone?: 'default' | 'ok' | 'warn' }) {
  const color = tone === 'ok' ? 'text-[var(--ok)]' : tone === 'warn' ? 'text-[var(--warn)]' : 'text-[var(--text)]';
  return (
    <div className="card p-4 md:p-5">
      <p className="kpi-label">{label}</p>
      <p className={cn('kpi-value', color)}>{value}</p>
      <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{hint}</p>
    </div>
  );
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3.5">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">{hint}</p>
    </div>
  );
}

function ReportRow({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'ok' | 'warn' | 'danger' }) {
  const color = tone === 'ok' ? 'text-[var(--ok)]' : tone === 'warn' ? 'text-[var(--warn)]' : tone === 'danger' ? 'text-[var(--danger)]' : 'text-[var(--text)]';
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-2 last:border-b-0 last:pb-0">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span className={cn('text-base font-semibold', color)}>{value}</span>
    </div>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <p className="mt-4 rounded-[14px] border border-dashed border-[var(--border)] px-3.5 py-4 text-sm leading-6 text-[var(--text-muted)]">
      {text}
    </p>
  );
}
