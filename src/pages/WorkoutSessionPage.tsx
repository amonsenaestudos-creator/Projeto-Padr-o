import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Clock, Flag, Loader2, Music2, Plus, Timer, Trash2 } from 'lucide-react';
import { PageHeader, SkeletonList } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';
import { useWorkoutStore } from '@/stores/workoutStore';
import type { ActiveWorkoutSession, Exercise, WorkoutSessionSet } from '@/types';
import {
  clearRestTimer, computeElapsedSeconds, discardSession, finishSession, formatElapsed, formatKg,
  getActiveSession, logSet, nextSetIndex, parseIntegerInput, parseWeightInput, removeSessionSet,
  restRemainingSeconds, summarizeSets, type FinishSessionResult,
} from '@/services/workoutSession';
import { lastPerformance, listExerciseLogs, type ExerciseLog } from '@/services/exerciseLogs';
import { listWorkoutPlaylists, type MusicPlaylist } from '@/services/music';
import { uiFeedback } from '@/services/sound';
import { cn, formatDateBR, todayISO } from '@/utils/date';

/**
 * Modo de Treino: tela da sessao em andamento.
 *
 * - Cronometro e descanso sao derivados de timestamps salvos no banco
 *   (`started_at` e `rest_ends_at`); fechar e reabrir o app nao perde o tempo.
 * - Cada serie registrada vai para `workout_session_sets` na hora; a sessao so
 *   vira registro no historico quando o treino e finalizado.
 * - O aviso sonoro/vibracao do descanso so acontece com a tela aberta e onde o
 *   aparelho suporta; nada e prometido em segundo plano.
 */

function firstNumber(raw: string | null | undefined): string {
  if (!raw) return '';
  const match = String(raw).match(/\d+(?:[.,]\d+)?/);
  return match ? match[0].replace(',', '.') : '';
}

function formatSetLoad(set: Pick<WorkoutSessionSet, 'weight' | 'reps' | 'rir' | 'isWarmup'>): string {
  const parts: string[] = [];
  if (typeof set.weight === 'number') parts.push(`${formatKg(set.weight)} kg`);
  parts.push(`${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`);
  if (set.rir != null) parts.push(`RIR ${set.rir}`);
  if (set.isWarmup) parts.push('aquecimento');
  return parts.join(' · ');
}

export function WorkoutSessionPage() {
  const settingsValues = useSettingsStore((s) => s.values);
  const [session, setSession] = useState<ActiveWorkoutSession | null>(null);
  const [exerciseLogs, setExerciseLogs] = useState<ExerciseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [finishOpen, setFinishOpen] = useState(false);
  const [finishNotes, setFinishNotes] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [finished, setFinished] = useState<FinishSessionResult | null>(null);
  const [workoutPlaylists, setWorkoutPlaylists] = useState<MusicPlaylist[]>([]);
  const [musicDismissed, setMusicDismissed] = useState(false);
  const prevRestRemaining = useRef(0);

  useEffect(() => {
    let alive = true;
    void listWorkoutPlaylists().then((items) => { if (alive) setWorkoutPlaylists(items); }).catch(() => { if (alive) setWorkoutPlaylists([]); });
    return () => { alive = false; };
  }, []);

  const reload = useCallback(async () => {
    try {
      const active = await getActiveSession();
      setSession(active);
      setLoadError(null);
      if (active?.workoutId) {
        try { setExerciseLogs(await listExerciseLogs(active.workoutId)); }
        catch { setExerciseLogs([]); }
      }
      return active;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar o treino em andamento.');
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      await reload();
      if (mounted) setLoading(false);
    })();
    return () => { mounted = false; };
  }, [reload]);

  // Relogio da tela: o tempo real e sempre recalculado a partir dos timestamps salvos.
  useEffect(() => {
    setNowMs(Date.now());
    if (!session) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [session?.id, session?.restEndsAt]);

  const sets = session?.sets ?? [];
  const restEndsAt = session?.restEndsAt ?? null;
  const restRemaining = restEndsAt ? restRemainingSeconds(restEndsAt, nowMs) : 0;

  // Quando o descanso chega ao fim: avisa uma unica vez se acabou com a tela
  // aberta (previous > 0) e limpa o timer no banco; se ja estava vencido ao
  // abrir o app, so limpa em silencio.
  useEffect(() => {
    if (!restEndsAt || !session) {
      prevRestRemaining.current = 0;
      return;
    }
    const previous = prevRestRemaining.current;
    prevRestRemaining.current = restRemaining;
    if (restRemaining > 0) return;
    if (previous > 0) uiFeedback('alarm', useSettingsStore.getState().values);
    void clearRestTimer(session.id).then(() => reload());
  }, [restRemaining, restEndsAt, session, reload]);

  const restLabel = useMemo(() => {
    const next = session?.restNextLabel?.trim();
    return next || 'próxima série';
  }, [session?.restNextLabel]);

  const handleLogSet = useCallback(async (input: {
    exerciseId: string; exerciseName: string; weight: number | null; reps: number; rir: number | null; isWarmup: boolean;
  }) => {
    if (!session) return;
    setError(null);
    setNotice(null);
    await logSet({
      sessionId: session.id,
      exerciseId: input.exerciseId,
      exerciseName: input.exerciseName,
      weight: input.weight,
      reps: input.reps,
      rir: input.rir,
      isWarmup: input.isWarmup,
      restLabel: input.exerciseName,
    });
    setNowMs(Date.now());
    await reload();
    uiFeedback('capture', useSettingsStore.getState().values);
  }, [session, reload]);

  const handleRemoveSet = useCallback(async (setId: string) => {
    setError(null);
    try {
      await removeSessionSet(setId);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover a série.');
    }
  }, [reload]);

  const skipRest = useCallback(async () => {
    if (!session) return;
    try {
      await clearRestTimer(session.id);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível encerrar o descanso.');
    }
  }, [session, reload]);

  const submitFinish = useCallback(async () => {
    if (!session) return;
    setFinishing(true);
    setError(null);
    try {
      const result = await finishSession(session.id, finishNotes);
      setFinished(result);
      setSession(null);
      setFinishOpen(false);
      setFinishNotes('');
      setDiscardOpen(false);
      await useWorkoutStore.getState().load();
      uiFeedback('success', useSettingsStore.getState().values);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível finalizar o treino.');
    } finally {
      setFinishing(false);
    }
  }, [session, finishNotes]);

  const confirmDiscard = useCallback(async () => {
    if (!session) return;
    setDiscarding(true);
    setError(null);
    try {
      await discardSession(session.id);
      setSession(null);
      setDiscardOpen(false);
      setNotice('Treino descartado. Nenhuma série foi para o histórico.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível descartar o treino.');
    } finally {
      setDiscarding(false);
    }
  }, [session, reload]);

  if (loading) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Modo de treino" title="Carregando treino" />
        <div role="status" aria-label="Carregando"><SkeletonList rows={3} /></div>
      </div>
    );
  }

  if (finished) {
    const { summary } = finished;
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Modo de treino"
          title="Treino concluído"
          description="A sessão foi salva no histórico e as cargas entraram na progressão de cada exercício."
        />
        <section className="card p-6 md:p-8">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ok)_16%,transparent)] text-[var(--ok)]">
              <Check className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-semibold">Tudo registrado</p>
              <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
                {formatElapsed(finished.durationSeconds)} de treino · {summary.workingSets} {summary.workingSets === 1 ? 'série' : 'séries'} de trabalho
                {summary.warmupSets > 0 ? ` (+${summary.warmupSets} de aquecimento)` : ''} · {summary.exercises} {summary.exercises === 1 ? 'exercício' : 'exercícios'}
                {summary.volumeKg > 0 ? ` · volume ${formatKg(summary.volumeKg)} kg` : ''}.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/treinos" className="btn-primary">Voltar aos treinos</Link>
          </div>
        </section>
      </div>
    );
  }

  if (loadError && !session) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Modo de treino"
          title="Treino em andamento"
          actions={<Link to="/treinos" className="btn-secondary">Voltar aos treinos</Link>}
        />
        <p role="alert" className="card p-4 text-sm text-[var(--danger)]">{loadError}</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Modo de treino"
          title="Nenhum treino em andamento"
          description="Abra um treino em Treinos e toque em “Iniciar treino” para registrar as séries uma a uma, com cronômetro e descanso por exercício."
          actions={<Link to="/treinos" className="btn-primary">Ir para Treinos</Link>}
        />
        {notice && <p role="status" className="card p-4 text-sm text-[var(--ok)]">{notice}</p>}
      </div>
    );
  }

  const workout = session.workout;
  const elapsed = computeElapsedSeconds(session.startedAt, nowMs);
  const summary = summarizeSets(sets);
  const nextRestExercise = (workout?.exercises ?? []).find((ex) => ex.name === session.restNextLabel);
  const restTotal = Math.max(15, Math.min(600, nextRestExercise?.restSeconds ?? 60));
  const lastLoad = exerciseLogs.find((log) => log.weight != null)?.weight ?? null;
  const knownIds = new Set((workout?.exercises ?? []).map((ex) => ex.id));
  const orphanSets = sets.filter((s) => s.exerciseId && !knownIds.has(s.exerciseId));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Modo de treino"
        title={workout?.name ?? 'Treino em andamento'}
        description="Registre cada série conforme fizer. O cronômetro e o descanso são calculados pelo relógio, então fechar e reabrir o app não perde o tempo."
        meta={(
          <>
            <span className="badge badge-info tabular" aria-label={`Tempo decorrido: ${formatElapsed(elapsed)}`}>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {formatElapsed(elapsed)}
            </span>
            <span className="badge badge-neutral tabular">{summary.workingSets} {summary.workingSets === 1 ? 'série' : 'séries'}</span>
            {summary.volumeKg > 0 && <span className="badge badge-neutral tabular">volume {formatKg(summary.volumeKg)} kg</span>}
          </>
        )}
        actions={<Link to="/treinos" className="btn-secondary">Voltar aos treinos</Link>}
      />

      {workoutPlaylists.length > 0 && !musicDismissed && (settingsValues.workout_music_mode ?? 'ask') !== 'off' && (
        <section className="card border-[color-mix(in_srgb,var(--accent)_30%,var(--border))] p-4" aria-label="Playlist de treino">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-muted)] text-[var(--accent)]">
                <Music2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Playlist de treino</p>
                <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">
                  O ORBE não toca áudio escondido: a playlist abre na tela de Música (player oficial ou app original). O treino continua salvo aqui para você retomar depois.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {workoutPlaylists.map((playlist) => (
                    <Link key={playlist.id} to={`/musica?playlist=${encodeURIComponent(playlist.id)}`} className="btn-primary !min-h-9 px-3 text-xs">
                      <Music2 className="h-3.5 w-3.5" aria-hidden="true" /> Abrir “{playlist.name}”
                    </Link>
                  ))}
                </div>
              </div>
            </div>
            <button type="button" className="btn-ghost !min-h-8 shrink-0 px-2 text-xs" onClick={() => setMusicDismissed(true)}>Agora não</button>
          </div>
        </section>
      )}

      {workout && (
        <section className="session-stage" aria-label={restRemaining > 0 ? 'Descanso em andamento' : 'Palco do treino'}>
          <div className="session-stage-head">
            <div className="min-w-0">
              <p className="session-kicker">{restRemaining > 0 ? 'Descanso' : 'Sessão em andamento'}</p>
              <p className="session-next truncate">
                {restRemaining > 0 ? `Próxima: ${restLabel || 'série seguinte'}` : (workout.exercises.length > 0 ? `${workout.exercises.length} exercícios na ficha` : 'Ficha sem exercícios')}
              </p>
            </div>
            <span className="session-live"><i aria-hidden="true" /> {restRemaining > 0 ? 'Descansando' : 'Ativo'}</span>
          </div>

          <div className="session-body">
            {restRemaining > 0 && (
              <div className="session-ring" role="timer" aria-live="polite" aria-label={`Descanso: ${formatElapsed(restRemaining)} restantes de ${formatElapsed(restTotal)}`}>
                <svg viewBox="0 0 176 176" width="176" height="176" aria-hidden="true">
                  <circle cx="88" cy="88" r="78" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="10" />
                  <circle
                    cx="88"
                    cy="88"
                    r="78"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 78}
                    strokeDashoffset={2 * Math.PI * 78 * (1 - Math.min(1, Math.max(0, restRemaining / restTotal)))}
                  />
                </svg>
                <div className="session-ring-center">
                  <p className="session-time">{formatElapsed(restRemaining)}</p>
                  <p className="session-caption">de {formatElapsed(restTotal)}</p>
                </div>
              </div>
            )}

            <div className="session-stats">
              <div className="session-stat">
                <span>Tempo total</span>
                <strong>{formatElapsed(elapsed)}</strong>
              </div>
              <div className="session-stat">
                <span>Séries</span>
                <strong>{summary.workingSets}</strong>
              </div>
              <div className="session-stat">
                <span>Última carga</span>
                <strong>{lastLoad != null ? `${formatKg(lastLoad)} kg` : '—'}</strong>
              </div>
            </div>
          </div>

          <div className="session-actions">
            {restRemaining > 0 ? (
              <button type="button" className="session-btn session-btn-primary" onClick={() => void skipRest()}>
                <Timer className="h-4 w-4" aria-hidden="true" /> Pular descanso
              </button>
            ) : (
              <p className="session-note">
                O descanso começa sozinho ao registrar uma série com descanso configurado na ficha. Tempo e descanso são calculados pelo relógio, então fechar o app não perde nada.
              </p>
            )}
          </div>
        </section>
      )}

      {error && <p role="alert" className="rounded-[12px] border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3.5 py-2.5 text-sm text-[var(--danger)]">{error}</p>}
      {notice && <p role="status" className="text-sm text-[var(--ok)]">{notice}</p>}

      {!workout ? (
        <section className="card p-5 md:p-6">
          <p className="text-sm font-semibold">O treino desta sessão não está mais disponível.</p>
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
            Ele pode ter sido excluído em Treinos. Você pode descartar a sessão e começar de novo por lá.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {discardOpen ? (
              <span className="inline-flex items-center gap-2 text-xs">
                <button type="button" className="btn-danger px-3 py-2 text-xs" disabled={discarding} onClick={() => void confirmDiscard()}>
                  {discarding ? 'Descartando...' : 'Sim, descartar'}
                </button>
                <button type="button" className="btn-ghost px-2.5 py-2 text-xs" onClick={() => setDiscardOpen(false)}>Cancelar</button>
              </span>
            ) : (
              <button type="button" className="btn-secondary px-3 py-2 text-xs text-[var(--danger)]" onClick={() => setDiscardOpen(true)}>Descartar sessão</button>
            )}
          </div>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="space-y-4">
            {workout.exercises.length === 0 && (
              <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3.5 py-3 text-sm text-[var(--text-muted)]">
                Este treino não tem exercícios. Volte aos treinos para adicionar ou descarte a sessão.
              </p>
            )}
            {workout.exercises.map((ex, position) => {
              const exSets = sets
                .filter((s) => s.exerciseId === ex.id)
                .sort((a, b) => a.setIndex - b.setIndex);
              const last = lastPerformance(exerciseLogs, ex.name);
              return (
                <ExerciseSessionCard
                  key={ex.id}
                  index={position + 1}
                  exercise={ex}
                  sets={exSets}
                  lastLog={last}
                  onLog={handleLogSet}
                  onRemoveSet={handleRemoveSet}
                />
              );
            })}
            {orphanSets.length > 0 && (
              <section className="card p-4 md:p-5">
                <p className="text-sm font-semibold">Séries de exercícios removidos da ficha</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">Elas continuam contando no resumo e no registro; remova se não fizerem parte do treino.</p>
                <ul className="mt-3 space-y-1.5">
                  {orphanSets.map((s) => (
                    <SessionSetRow key={s.id} set={s} showExerciseName onRemove={() => void handleRemoveSet(s.id)} />
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24">
            <section className="card p-4 md:p-5">
              <p className="section-title">Resumo do treino</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <SummaryStat label="Tempo" value={formatElapsed(elapsed)} />
                <SummaryStat label="Séries" value={String(summary.workingSets)} hint={summary.warmupSets > 0 ? `+${summary.warmupSets} aquec.` : undefined} />
                <SummaryStat label="Exercícios" value={String(summary.exercises)} />
                <SummaryStat label="Volume" value={summary.volumeKg > 0 ? `${formatKg(summary.volumeKg)} kg` : '—'} />
              </div>

              {!finishOpen && (
                <>
                  <button
                    type="button"
                    className="btn-primary mt-4 w-full"
                    disabled={sets.length === 0}
                    onClick={() => { setFinishOpen(true); setError(null); }}
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" /> Finalizar treino
                  </button>
                  {sets.length === 0 && (
                    <p className="mt-2 text-[11px] leading-4 text-[var(--text-soft)]">Registre ao menos uma série para finalizar.</p>
                  )}
                </>
              )}

              {finishOpen && (
                <div className="mt-4 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
                  <label className="label" htmlFor="session-finish-notes">Notas do treino (opcional)</label>
                  <textarea
                    id="session-finish-notes"
                    className="input min-h-[70px] resize-y py-2.5 text-sm"
                    placeholder="Como foi o treino, sensações, ajustes..."
                    maxLength={600}
                    value={finishNotes}
                    onChange={(e) => setFinishNotes(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">O resumo de séries, tempo e volume entra automaticamente nas notas do histórico.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className="btn-primary px-3 py-2 text-xs" disabled={finishing} onClick={() => void submitFinish()}>
                      {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      {finishing ? 'Salvando...' : 'Confirmar e salvar'}
                    </button>
                    <button type="button" className="btn-ghost px-2.5 py-2 text-xs" disabled={finishing} onClick={() => setFinishOpen(false)}>Cancelar</button>
                  </div>
                </div>
              )}

              <div className="mt-4 border-t border-[var(--border)] pt-3">
                {discardOpen ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[var(--text-muted)]">Descartar apaga as séries desta sessão. Continuar?</span>
                    <button type="button" className="btn-secondary px-2.5 py-1.5 text-xs text-[var(--danger)]" disabled={discarding} onClick={() => void confirmDiscard()}>
                      {discarding ? 'Descartando...' : 'Sim, descartar'}
                    </button>
                    <button type="button" className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setDiscardOpen(false)}>Não</button>
                  </div>
                ) : (
                  <button type="button" className="text-xs text-[var(--danger)] hover:underline" onClick={() => setDiscardOpen(true)}>
                    Descartar treino
                  </button>
                )}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

function SummaryStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-soft)]">{label}</p>
      <p className="mt-0.5 text-base font-semibold tabular leading-tight">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-[var(--text-soft)]">{hint}</p>}
    </div>
  );
}

function SessionSetRow({ set, showExerciseName = false, onRemove }: {
  set: WorkoutSessionSet; showExerciseName?: boolean; onRemove: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2">
      <span className={cn('min-w-0 text-xs tabular', set.isWarmup && 'text-[var(--text-muted)]')}>
        <span className="font-semibold text-[var(--text)]">#{set.setIndex}</span>
        {showExerciseName ? ` · ${set.exerciseName}` : ''} · {formatSetLoad(set)}
      </span>
      <button
        type="button"
        className="icon-btn !h-8 !w-8 shrink-0"
        onClick={onRemove}
        aria-label={`Remover série ${set.setIndex}${showExerciseName ? ` de ${set.exerciseName}` : ''}`}
        title="Remover série"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}

function ExerciseSessionCard({ exercise, index, sets, lastLog, onLog, onRemoveSet }: {
  exercise: Exercise;
  index: number;
  sets: WorkoutSessionSet[];
  lastLog: ExerciseLog | null;
  onLog: (input: {
    exerciseId: string; exerciseName: string; weight: number | null; reps: number; rir: number | null; isWarmup: boolean;
  }) => Promise<void>;
  onRemoveSet: (setId: string) => Promise<void>;
}) {
  const latestSet = sets.length > 0 ? sets[sets.length - 1] : null;
  const [weight, setWeight] = useState(() => {
    if (latestSet && typeof latestSet.weight === 'number') return String(latestSet.weight).replace('.', ',');
    if (lastLog?.weight != null) return String(lastLog.weight).replace('.', ',');
    return firstNumber(exercise.weight);
  });
  const [reps, setReps] = useState(() => {
    if (latestSet) return String(latestSet.reps);
    const prescription = exercise.reps.match(/\d+/);
    if (prescription) return prescription[0]!;
    return firstNumber(lastLog?.reps);
  });
  const [rir, setRir] = useState('');
  const [isWarmup, setIsWarmup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doneWorking = sets.filter((s) => !s.isWarmup).length;
  const planned = Math.max(1, exercise.setsCount);
  const prescription = [
    exercise.muscleGroup || null,
    `${exercise.setsCount} ${exercise.setsCount === 1 ? 'série' : 'séries'}`,
    exercise.reps ? `${exercise.reps} reps` : null,
    exercise.weight ? `carga ${exercise.weight}` : null,
    exercise.restSeconds ? `descanso ${exercise.restSeconds}s` : null,
  ].filter(Boolean).join(' · ');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let parsedWeight: number | null;
    let parsedReps: number | null;
    let parsedRir: number | null;
    try {
      parsedWeight = parseWeightInput(weight);
      parsedReps = parseIntegerInput(reps, 'repetições', 1, 200);
      parsedRir = parseIntegerInput(rir, 'RIR', 0, 10, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confira os valores da série.');
      return;
    }
    if (parsedReps == null) return;
    setBusy(true);
    try {
      await onLog({
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        weight: parsedWeight,
        reps: parsedReps,
        rir: parsedRir,
        isWarmup,
      });
      // Mantem carga e reps digitadas para a proxima serie; so limpa RIR e aquecimento.
      setIsWarmup(false);
      setRir('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar a série.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card p-4 md:p-5">
      <div className="session-exercise-head">
        <span className="session-index" aria-hidden="true">{index}</span>
        <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold">{exercise.name}</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{prescription}</p>
          </div>
          <span className={cn('badge shrink-0', doneWorking >= planned ? 'badge-ok' : 'badge-neutral')}>
            {doneWorking}/{planned} séries
          </span>
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-4 text-[var(--text-soft)]">
        {lastLog
          ? `Última vez (${lastLog.date === todayISO() ? 'hoje' : formatDateBR(lastLog.date)}): ${lastLog.sets ?? '—'}×${lastLog.reps || '—'}${lastLog.weight != null ? ` · ${formatKg(lastLog.weight)} kg` : ''}`
          : 'Sem registro anterior neste exercício.'}
        {exercise.notes ? ` · ${exercise.notes}` : ''}
      </p>

      {sets.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {sets.map((s) => (
            <SessionSetRow key={s.id} set={s} onRemove={() => { void onRemoveSet(s.id); }} />
          ))}
        </ul>
      )}

      <form className="mt-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3" onSubmit={submit}>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label" htmlFor={`w-${exercise.id}`}>Carga (kg)</label>
            <input
              id={`w-${exercise.id}`}
              className="input !min-h-10 px-2 text-center text-sm tabular"
              inputMode="decimal"
              placeholder="0"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor={`r-${exercise.id}`}>Repetições *</label>
            <input
              id={`r-${exercise.id}`}
              className="input !min-h-10 px-2 text-center text-sm tabular"
              inputMode="numeric"
              placeholder="10"
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="label" htmlFor={`rir-${exercise.id}`}>RIR</label>
            <input
              id={`rir-${exercise.id}`}
              className="input !min-h-10 px-2 text-center text-sm tabular"
              inputMode="numeric"
              placeholder="—"
              value={rir}
              onChange={(e) => setRir(e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--accent)]"
              checked={isWarmup}
              onChange={(e) => setIsWarmup(e.target.checked)}
            />
            Aquecimento
          </label>
          <button type="submit" className="btn-primary !min-h-10 px-4 text-sm" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {busy ? 'Registrando...' : `Registrar série ${nextSetIndex(sets, exercise.id)}`}
          </button>
        </div>
        {rir.trim() !== '' && (
          <p className="mt-1.5 text-[11px] text-[var(--text-soft)]">RIR é quantas repetições ainda cabiam ao fim da série (0 = falhou na última).</p>
        )}
        {error && <p role="alert" className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
      </form>
    </article>
  );
}
