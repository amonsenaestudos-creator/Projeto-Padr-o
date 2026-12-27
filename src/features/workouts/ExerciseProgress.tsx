import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, TrendingUp, Trash2 } from 'lucide-react';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import type { WorkoutWithExercises } from '@/types';
import {
  createExerciseLog, lastPerformance, listExerciseLogs, personalBest, progressionHint, removeExerciseLog,
  suggestProgression, type ExerciseLog,
} from '@/services/exerciseLogs';
import { updateExercise } from '@/services/workouts';
import { useWorkoutStore } from '@/stores/workoutStore';
import { LoadChart } from './LoadChart';

/**
 * Progressão de treino: mostra o último registro e o recorde de cada exercício e
 * deixa anotar as cargas do dia em um formulário só. Não cria meta nenhuma:
 * só evidencia o que já foi feito.
 */

interface Draft {
  sets: string;
  reps: string;
  weight: string;
  include: boolean;
}

export function ExerciseProgress({ workout }: { workout: WorkoutWithExercises }) {
  const [logs, setLogs] = useState<ExerciseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmProgressionId, setConfirmProgressionId] = useState<string | null>(null);
  const [applyingProgression, setApplyingProgression] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setLogs(await listExerciseLogs(workout.id)); }
    catch { setError('Não foi possível carregar o histórico de cargas.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [workout.id]);

  const openForm = () => {
    const next: Record<string, Draft> = {};
    for (const ex of workout.exercises) {
      const last = lastPerformance(logs, ex.name);
      next[ex.id] = {
        sets: String(last?.sets ?? ex.setsCount ?? ''),
        reps: last?.reps ?? ex.reps ?? '',
        weight: last?.weight != null ? String(last.weight) : '',
        include: false,
      };
    }
    setDrafts(next);
    setDate(todayISO());
    setOpen(true);
    setError(null);
    setNotice(null);
  };

  const save = async () => {
    const chosen = workout.exercises.filter((ex) => drafts[ex.id]?.include);
    if (chosen.length === 0) { setError('Marque ao menos um exercício que você fez.'); return; }
    setSaving(true);
    setError(null);
    try {
      for (const ex of chosen) {
        const draft = drafts[ex.id]!;
        await createExerciseLog({
          workoutId: workout.id,
          exerciseId: ex.id,
          exerciseName: ex.name,
          date,
          sets: draft.sets ? Number(draft.sets) : null,
          reps: draft.reps,
          weight: draft.weight ? Number(draft.weight.replace(',', '.')) : null,
        });
      }
      setOpen(false);
      setNotice(`${chosen.length} exercício(s) registrado(s).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar as cargas.');
    } finally {
      setSaving(false);
    }
  };

  const applyProgression = async (ex: WorkoutWithExercises['exercises'][number], nextWeight: number) => {
    setApplyingProgression(true);
    setError(null);
    setNotice(null);
    try {
      const weightLabel = `${nextWeight.toLocaleString('pt-BR')} kg`;
      await updateExercise(ex.id, {
        name: ex.name, muscleGroup: ex.muscleGroup, setsCount: ex.setsCount, reps: ex.reps,
        weight: weightLabel, restSeconds: ex.restSeconds, notes: ex.notes,
      });
      await useWorkoutStore.getState().load();
      setConfirmProgressionId(null);
      setNotice(`Carga de ${ex.name} atualizada para ${weightLabel} na ficha.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a carga do exercício.');
    } finally {
      setApplyingProgression(false);
    }
  };

  const latest = useMemo(() => logs.slice(0, 8), [logs]);

  return (
    <div className="mt-4 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <TrendingUp className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Progressão
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--text-soft)]">Carga registrada por exercício, sem meta inventada.</p>
        </div>
        <button className="btn-secondary !min-h-8 text-xs" onClick={openForm} disabled={workout.exercises.length === 0}>
          Registrar cargas de hoje
        </button>
      </div>

      {notice && <p className="mt-2 text-xs text-[var(--ok)]" role="status">{notice}</p>}
      {error && <p className="mt-2 text-xs text-[var(--danger)]" role="alert">{error}</p>}

      {!loading && workout.exercises.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {workout.exercises.map((ex) => {
            const last = lastPerformance(logs, ex.name);
            const pr = personalBest(logs, ex.name);
            const suggestion = suggestProgression(ex, last);
            const confirming = confirmProgressionId === ex.id;
            const nextWeight = suggestion.suggestedWeight;
            return (
              <li key={ex.id} className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,190px)] sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold">{ex.name}</p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-soft)]">
                          {ex.muscleGroup || 'Grupo livre'} · ficha {ex.setsCount} × {ex.reps || 'livre'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[18px] font-semibold leading-none tabular">
                          {last?.weight != null ? `${last.weight.toLocaleString('pt-BR')} kg` : '—'}
                        </p>
                        <p className="mt-1 text-[10.5px] text-[var(--text-soft)]">
                          {last ? (last.date === todayISO() ? 'hoje' : formatDateBR(last.date)) : 'sem registro'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {pr != null && <span className="chip px-2 py-0 text-[10px]">Recorde {pr.toLocaleString('pt-BR')} kg</span>}
                      <span className="chip px-2 py-0 text-[10px]">
                        {last ? `${last.sets ?? '—'} séries × ${last.reps || '—'}` : 'sem série registrada'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-4 text-[var(--text-soft)]">{progressionHint(ex, last)}</p>
                  </div>
                  <LoadChart logs={logs} exerciseName={ex.name} />
                </div>
                {suggestion.kind === 'increase' && nextWeight != null && (
                  confirming ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-elev)] px-2.5 py-2 text-[11px]">
                      <span>Atualizar a carga de <strong>{ex.name}</strong> na ficha para <strong>{nextWeight.toLocaleString('pt-BR')} kg</strong>?</span>
                      <button type="button" className="btn-primary !min-h-8 px-2.5 text-xs" disabled={applyingProgression} onClick={() => void applyProgression(ex, nextWeight)}>
                        {applyingProgression ? 'Atualizando...' : 'Confirmar'}
                      </button>
                      <button type="button" className="btn-ghost !min-h-8 px-2.5 text-xs" disabled={applyingProgression} onClick={() => setConfirmProgressionId(null)}>
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="btn-secondary mt-1.5 !min-h-8 px-2.5 text-xs" onClick={() => { setNotice(null); setConfirmProgressionId(ex.id); }}>
                      Aceitar sugestão: {nextWeight.toLocaleString('pt-BR')} kg
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}

      {open && (
        <div className="mt-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-elev)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Data</span>
              <input type="date" className="input !min-h-8 !w-auto !py-1 text-xs" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <p className="text-[11px] text-[var(--text-muted)]">Marque o que você fez e ajuste as cargas reais.</p>
          </div>
          <div className="mt-2 space-y-1.5">
            {workout.exercises.map((ex) => {
              const draft = drafts[ex.id];
              if (!draft) return null;
              return (
                <div key={ex.id} className={cn('grid items-center gap-1.5 rounded-[10px] px-2 py-1.5 sm:grid-cols-[auto_1fr_repeat(3,72px)]', draft.include ? 'bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]' : '')}>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={draft.include}
                      onChange={(e) => setDrafts({ ...drafts, [ex.id]: { ...draft, include: e.target.checked } })}
                      aria-label={`Incluir ${ex.name}`}
                    />
                  </label>
                  <span className="truncate text-xs">{ex.name}</span>
                  <input className="input !min-h-8 !py-1 text-center text-xs tabular" inputMode="numeric" placeholder="séries" aria-label={`Séries de ${ex.name}`} value={draft.sets} onChange={(e) => setDrafts({ ...drafts, [ex.id]: { ...draft, sets: e.target.value } })} />
                  <input className="input !min-h-8 !py-1 text-center text-xs tabular" placeholder="reps" aria-label={`Repetições de ${ex.name}`} value={draft.reps} onChange={(e) => setDrafts({ ...drafts, [ex.id]: { ...draft, reps: e.target.value } })} />
                  <input className="input !min-h-8 !py-1 text-center text-xs tabular" inputMode="decimal" placeholder="kg" aria-label={`Carga de ${ex.name}`} value={draft.weight} onChange={(e) => setDrafts({ ...drafts, [ex.id]: { ...draft, weight: e.target.value } })} />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-primary !min-h-8 text-xs" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />} Salvar registros
            </button>
            <button className="btn-ghost !min-h-8 text-xs" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {latest.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] text-[var(--text-muted)]">Ver últimos registros ({logs.length})</summary>
          <ul className="mt-1.5 space-y-1 text-[11px] text-[var(--text-muted)]">
            {latest.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-2 tabular">
                <span className="truncate">{formatDateBR(log.date)} · {log.exerciseName}</span>
                <span className="flex shrink-0 items-center gap-2">
                  {log.sets ?? '—'}×{log.reps || '—'}{log.weight != null ? ` · ${log.weight.toLocaleString('pt-BR')} kg` : ''}
                  <button className="icon-btn !h-7 !w-7" onClick={() => void removeExerciseLog(log.id).then(load)} aria-label={`Excluir registro de ${log.exerciseName}`}>
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
