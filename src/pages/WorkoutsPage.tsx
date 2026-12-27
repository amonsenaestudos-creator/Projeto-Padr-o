import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, Timer } from 'lucide-react';
import { useWorkoutStore } from '@/stores/workoutStore';
import type { ActiveWorkoutSession, WorkoutWithExercises } from '@/types';
import type { WorkoutInput, ExerciseInput, WorkoutLogInput } from '@/services/workouts';
import { computeElapsedSeconds, formatElapsed, getActiveSession, startSession } from '@/services/workoutSession';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { SkeletonList, PageHeader } from '@/components/ui';
import { ExerciseProgress } from '@/features/workouts/ExerciseProgress';
import { useSettingsStore } from '@/stores/settingsStore';
import { listWorkoutPlaylists } from '@/services/music';

const dayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function WorkoutsPage() {
  const workouts = useWorkoutStore((s) => s.workouts);
  const logs = useWorkoutStore((s) => s.logs);
  const loading = useWorkoutStore((s) => s.loading);
  const load = useWorkoutStore((s) => s.load);
  const createWorkout = useWorkoutStore((s) => s.createWorkout);
  const updateWorkout = useWorkoutStore((s) => s.updateWorkout);
  const removeWorkout = useWorkoutStore((s) => s.removeWorkout);
  const addExercise = useWorkoutStore((s) => s.addExercise);
  const removeExercise = useWorkoutStore((s) => s.removeExercise);
  const addLog = useWorkoutStore((s) => s.addLog);
  const removeLog = useWorkoutStore((s) => s.removeLog);
  const navigate = useNavigate();
  const settingsValues = useSettingsStore((s) => s.values);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WorkoutWithExercises | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmLogId, setConfirmLogId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<ActiveWorkoutSession | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const reloadActive = useCallback(async () => {
    try { setActiveSession(await getActiveSession()); }
    catch { setActiveSession(null); }
  }, []);

  useEffect(() => { void load(); void reloadActive(); }, [load, reloadActive]);

  useEffect(() => {
    if (!activeSession) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  const startWorkout = async (w: WorkoutWithExercises) => {
    setStartError(null);
    if (w.exercises.length === 0) {
      setStartError('Adicione pelo menos um exercício antes de iniciar o treino.');
      return;
    }
    setStartingId(w.id);
    try {
      await startSession(w.id);
      // Preferencia explicita: abrir a playlist marcada como "de treino" numa nova aba.
      // Se o navegador bloquear a aba, o Modo de treino ainda oferece o botao "Abrir".
      if ((settingsValues.workout_music_mode ?? 'ask') === 'open') {
        try {
          const [first] = await listWorkoutPlaylists();
          if (first) window.open(`${import.meta.env.BASE_URL}musica?playlist=${encodeURIComponent(first.id)}`, '_blank', 'noopener');
        } catch { /* playlist e opcional; nunca impede o treino */ }
      }
      navigate('/treino');
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Não foi possível iniciar o treino.');
      await reloadActive();
    } finally {
      setStartingId(null);
    }
  };

  const todayWorkouts = useMemo(
    () => workouts.filter((w) => w.weekday === new Date().getDay()),
    [workouts],
  );

  const closeForm = () => { setFormOpen(false); setEditing(null); };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rotina"
        title="Treinos"
        description="Planeje cada treino com calma e registre o que realmente aconteceu."
        actions={(
          <button className="btn-primary self-start sm:self-auto" onClick={() => { setEditing(null); setFormOpen(true); }}>Novo treino</button>
        )}
      />

      {activeSession && (
        <section className="card border-[color-mix(in_srgb,var(--accent)_35%,var(--border))] p-5 md:p-6" aria-label="Treino em andamento">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-muted)] text-[var(--accent)]">
                <Timer className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="section-title">Treino em andamento</p>
                <h2 className="mt-0.5 truncate text-lg font-semibold">{activeSession.workout?.name ?? 'Treino'}</h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular">
                  {formatElapsed(computeElapsedSeconds(activeSession.startedAt, nowMs))} decorridos · {activeSession.sets.length} {activeSession.sets.length === 1 ? 'série registrada' : 'séries registradas'}
                </p>
              </div>
            </div>
            <Link to="/treino" className="btn-primary self-start px-4 sm:self-auto">Retomar treino</Link>
          </div>
        </section>
      )}

      {startError && (
        <p role="alert" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3.5 py-2.5 text-sm text-[var(--danger)]">
          <span>{startError}</span>
          {activeSession && <Link to="/treino" className="font-medium underline">Abrir treino em andamento</Link>}
        </p>
      )}

      {todayWorkouts.length > 0 && (
        <section className="card p-5 md:p-6">
          <p className="section-title">Programado para hoje</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {todayWorkouts.map((w) => (
              <span key={w.id} className="badge badge-info">{w.name} • {w.exercises.length} {w.exercises.length === 1 ? 'exercício' : 'exercícios'}</span>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">Sem cobrança: se hoje não der, o treino continua salvo para a próxima oportunidade.</p>
        </section>
      )}

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Planejamento'}</p>
              <h2 className="mt-1.5 text-lg font-semibold">{editing ? 'Editar treino' : 'Novo treino'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={closeForm}>Fechar</button>
          </div>
          <WorkoutForm
            initial={editing}
            onCancel={closeForm}
            onSubmit={async (input) => {
              if (editing) await updateWorkout(editing.id, input);
              else await createWorkout(input);
              closeForm();
            }}
          />
        </div>
      )}

      {loading && <div role="status" aria-label="Carregando"><SkeletonList rows={2} /></div>}

      {!loading && workouts.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-base font-semibold">Nenhum treino cadastrado</p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--text-muted)]">
            Crie um treino (ex.: “Força A” ou “Caminhada”) e adicione os exercícios com séries e repetições.
          </p>
          <button className="btn-primary mt-4" onClick={() => { setEditing(null); setFormOpen(true); }}>Criar primeiro treino</button>
        </div>
      )}

      <div className="space-y-3">
        {workouts.map((w) => {
          const open = openId === w.id;
          return (
            <article key={w.id} className="card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold">{w.name}</h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {w.weekday === null ? 'Sem dia fixo' : dayNames[w.weekday] ?? 'Dia inválido'}
                    {' • '}{w.exercises.length} {w.exercises.length === 1 ? 'exercício' : 'exercícios'}
                  </p>
                  {w.notes && <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{w.notes}</p>}
                </div>
                <span className="badge badge-neutral">{w.weekday === null ? 'Flexível' : dayNames[w.weekday]}</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {activeSession?.workoutId === w.id ? (
                  <Link to="/treino" className="btn-primary px-3 py-1.5 text-xs">
                    <Timer className="h-3.5 w-3.5" aria-hidden="true" /> Retomar treino
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="btn-primary px-3 py-1.5 text-xs"
                    onClick={() => void startWorkout(w)}
                    disabled={startingId === w.id || w.exercises.length === 0}
                    title={w.exercises.length === 0 ? 'Adicione exercícios antes de iniciar' : 'Iniciar o modo de treino'}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> {startingId === w.id ? 'Iniciando...' : 'Iniciar treino'}
                  </button>
                )}
                <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setOpenId(open ? null : w.id)} aria-expanded={open}>
                  {open ? 'Fechar exercícios' : 'Ver exercícios'}
                </button>
                <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => { setEditing(w); setFormOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar treino</button>
                {confirmId === w.id ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                    <span>Excluir treino e exercícios?</span>
                    <button className="font-medium text-[var(--danger)] hover:underline" onClick={async () => { await removeWorkout(w.id); setConfirmId(null); }}>Sim</button>
                    <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmId(null)}>Não</button>
                  </span>
                ) : (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmId(w.id)}>Excluir</button>
                )}
              </div>

              {open && (
                <div className="mt-5 border-t border-[var(--border)] pt-5">
                  {w.exercises.length === 0 ? (
                    <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">
                      Nenhum exercício ainda. Adicione abaixo o primeiro movimento.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {w.exercises.map((ex) => (
                        <div key={ex.id} className="flex items-start justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] px-3.5 py-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{ex.name}</p>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {[
                                ex.muscleGroup || null,
                                `${ex.setsCount} séries`,
                                ex.reps ? `${ex.reps} reps` : null,
                                ex.weight ? `carga ${ex.weight}` : null,
                                ex.restSeconds ? `descanso ${ex.restSeconds}s` : null,
                              ].filter(Boolean).join(' • ')}
                            </p>
                            {ex.notes && <p className="mt-1 text-xs text-[var(--text-muted)]">{ex.notes}</p>}
                          </div>
                          <button className="shrink-0 text-xs text-[var(--danger)] hover:underline" onClick={() => void removeExercise(ex.id)}>Remover</button>
                        </div>
                      ))}
                    </div>
                  )}

                  <ExerciseForm onAdd={async (input) => { await addExercise(w.id, input); }} />
                  <ExerciseProgress workout={w} />
                </div>
              )}
            </article>
          );
        })}
      </div>

      <SessionLogSection
        workouts={workouts}
        logs={logs}
        confirmLogId={confirmLogId}
        setConfirmLogId={setConfirmLogId}
        onAdd={addLog}
        onRemove={async (id) => { await removeLog(id); setConfirmLogId(null); }}
      />
    </div>
  );
}

function WorkoutForm({ initial, onCancel, onSubmit }: { initial: WorkoutWithExercises | null; onCancel: () => void; onSubmit: (i: WorkoutInput) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [weekday, setWeekday] = useState(initial?.weekday == null ? '' : String(initial.weekday));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Dê um nome ao treino.'); return; }
    setError(null); setSubmitting(true);
    try { await onSubmit({ name: name.trim(), weekday: weekday === '' ? null : Number(weekday), notes: notes.trim() }); }
    finally { setSubmitting(false); }
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="wk-name">Nome do treino *</label>
          <input id="wk-name" className="input" placeholder="Ex.: Força A" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </div>
        <div>
          <label className="label" htmlFor="wk-day">Dia da semana (opcional)</label>
          <select id="wk-day" className="input" value={weekday} onChange={(e) => setWeekday(e.target.value)}>
            <option value="">Sem dia fixo</option>
            {dayNames.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="wk-notes">Observações</label>
        <textarea id="wk-notes" className="input min-h-[70px] resize-y py-3" placeholder="Foco do treino, lembretes..." value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={600} />
      </div>
      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : initial ? 'Salvar alterações' : 'Criar treino'}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}

function ExerciseForm({ onAdd }: { onAdd: (i: ExerciseInput) => Promise<void> }) {
  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState('');
  const [setsCount, setSetsCount] = useState('3');
  const [reps, setReps] = useState('');
  const [weight, setWeight] = useState('');
  const [restSeconds, setRestSeconds] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Informe o nome do exercício.'); return; }
    setError(null); setBusy(true);
    try {
      await onAdd({
        name: name.trim(), muscleGroup: muscleGroup.trim(), setsCount: Math.max(1, Number(setsCount) || 1),
        reps: reps.trim(), weight: weight.trim(), restSeconds: restSeconds.trim() ? Math.max(0, Number(restSeconds) || 0) : null, notes: notes.trim(),
      });
      setName(''); setMuscleGroup(''); setSetsCount('3'); setReps(''); setWeight(''); setRestSeconds(''); setNotes('');
    } finally { setBusy(false); }
  };

  return (
    <form className="mt-4 rounded-[14px] border border-[var(--border)] p-3.5" onSubmit={submit}>
      <p className="text-sm font-semibold">Adicionar exercício</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input className="input sm:col-span-2" placeholder="Exercício (ex.: Agachamento)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do exercício" maxLength={100} />
        <input className="input" placeholder="Grupo muscular" value={muscleGroup} onChange={(e) => setMuscleGroup(e.target.value)} aria-label="Grupo muscular" maxLength={60} />
        <input className="input" placeholder="Séries" inputMode="numeric" value={setsCount} onChange={(e) => setSetsCount(e.target.value)} aria-label="Séries" />
        <input className="input" placeholder="Repetições (ex.: 8-12)" value={reps} onChange={(e) => setReps(e.target.value)} aria-label="Repetições" maxLength={40} />
        <input className="input" placeholder="Carga (ex.: 20 kg)" value={weight} onChange={(e) => setWeight(e.target.value)} aria-label="Carga" maxLength={40} />
        <input className="input" placeholder="Descanso (segundos)" inputMode="numeric" value={restSeconds} onChange={(e) => setRestSeconds(e.target.value)} aria-label="Descanso em segundos" />
        <input className="input" placeholder="Notas (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Notas do exercício" maxLength={200} />
      </div>
      {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
      <button type="submit" className="btn-secondary mt-3" disabled={busy}>{busy ? 'Adicionando...' : 'Adicionar exercício'}</button>
    </form>
  );
}

function SessionLogSection({ workouts, logs, confirmLogId, setConfirmLogId, onAdd, onRemove }: {
  workouts: WorkoutWithExercises[];
  logs: { id: string; workoutId: string | null; date: string; durationMinutes: number | null; notes: string }[];
  confirmLogId: string | null;
  setConfirmLogId: (id: string | null) => void;
  onAdd: (i: WorkoutLogInput) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [workoutId, setWorkoutId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) { setError('Informe a data da sessão.'); return; }
    setError(null); setBusy(true);
    try {
      await onAdd({
        workoutId: workoutId || null, date,
        durationMinutes: duration.trim() ? Math.max(0, Number(duration) || 0) : null, notes: notes.trim(),
      });
      setDuration(''); setNotes('');
    } finally { setBusy(false); }
  };

  return (
    <section className="card p-5 md:p-6">
      <p className="section-title">Histórico</p>
      <h2 className="mt-1.5 text-lg font-semibold">Registrar sessão concluída</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">Registre só o que aconteceu de fato, sem preencher o que não foi feito.</p>

      <form className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5" onSubmit={submit}>
        <select className="input" value={workoutId} onChange={(e) => setWorkoutId(e.target.value)} aria-label="Treino realizado">
          <option value="">Sem treino vinculado</option>
          {workouts.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data da sessão" />
        <input className="input" placeholder="Duração (min)" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} aria-label="Duração em minutos" />
        <input className="input sm:col-span-2 lg:col-span-1" placeholder="Notas (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Notas da sessão" maxLength={200} />
        <button type="submit" className="btn-secondary" disabled={busy}>{busy ? 'Salvando...' : 'Registrar sessão'}</button>
      </form>
      {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}

      {logs.length === 0 ? (
        <p className="mt-4 rounded-[14px] border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">
          Nenhuma sessão registrada ainda.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {logs.slice(0, 12).map((log) => {
            const w = workouts.find((x) => x.id === log.workoutId);
            return (
              <div key={log.id} className="flex items-start justify-between gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {formatDateBR(log.date)} • {w?.name ?? 'Sessão avulsa'}
                    {log.durationMinutes != null ? ` • ${log.durationMinutes} min` : ''}
                  </p>
                  {log.notes && <p className="mt-1 text-xs text-[var(--text-muted)]">{log.notes}</p>}
                </div>
                {confirmLogId === log.id ? (
                  <span className="inline-flex shrink-0 items-center gap-2 text-xs">
                    <button className="font-medium text-[var(--danger)] hover:underline" onClick={() => void onRemove(log.id)}>Excluir?</button>
                    <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmLogId(null)}>Não</button>
                  </span>
                ) : (
                  <button className={cn('shrink-0 text-xs text-[var(--danger)] hover:underline')} onClick={() => setConfirmLogId(log.id)}>Excluir</button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
