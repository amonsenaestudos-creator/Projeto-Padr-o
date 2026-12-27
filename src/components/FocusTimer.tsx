import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import {
  focusElapsedMinutes, listFocusSessions, remainingFromDeadline, saveFocusSession, summarizeFocus, type FocusSession,
} from '@/services/focus';
import { useSettingsStore } from '@/stores/settingsStore';
import { uiFeedback } from '@/services/sound';
import { cn, todayISO } from '@/utils/date';

const PRESETS = [15, 25, 50];

function clock(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Timer de foco.
 *
 * O contador é derivado de um prazo em timestamp (`Date.now() + restante`), não de
 * decrementos: se a aba dormir ou o navegador atrasar o intervalo, o tempo mostrado
 * continua correto. A sessão só é gravada ao encerrar, com o tempo realmente decorrido.
 *
 * Não bloqueia aplicativos, não notifica com o app fechado e não altera tarefas.
 */
export function FocusTimer({ playlistId }: { playlistId?: string | null }) {
  const [minutes, setMinutes] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const startedAtRef = useRef<string | null>(null);
  const deadlineRef = useRef<number | null>(null);
  const finishingRef = useRef(false);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => summarizeFocus(sessions, todayISO()), [sessions]);

  useEffect(() => {
    void listFocusSessions(20).then(setSessions).catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const left = remainingFromDeadline(deadlineRef.current ?? 0, Date.now());
      setRemaining(left);
      if (left <= 0) setRunning(false);
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (remaining !== 0 || !startedAtRef.current || finishingRef.current) return;
    void finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const setPreset = (value: number) => {
    // Com uma sessão em andamento (rodando ou pausada) o total não muda: o tempo
    // decorrido passaria a ser calculado contra outro total.
    if (running || startedAtRef.current) return;
    setMinutes(value);
    setRemaining(value * 60);
    setFeedback(null);
  };

  const start = () => {
    const total = minutes * 60;
    const current = remaining <= 0 ? total : remaining;
    if (remaining <= 0) setRemaining(total);
    deadlineRef.current = Date.now() + current * 1000;
    if (!startedAtRef.current) startedAtRef.current = new Date().toISOString();
    setRunning(true);
    setFeedback(null);
    uiFeedback('start', useSettingsStore.getState().values);
  };

  const pause = () => {
    if (deadlineRef.current) {
      setRemaining(remainingFromDeadline(deadlineRef.current, Date.now()));
      deadlineRef.current = null;
    }
    setRunning(false);
    uiFeedback('pause', useSettingsStore.getState().values);
  };

  const finish = async (save: boolean) => {
    if (finishingRef.current) return;
    const currentRemaining = deadlineRef.current
      ? remainingFromDeadline(deadlineRef.current, Date.now())
      : remaining;
    setRunning(false);
    deadlineRef.current = null;
    const started = startedAtRef.current;
    if (!save || !started) {
      startedAtRef.current = null;
      setRemaining(minutes * 60);
      return;
    }
    const elapsedMinutes = focusElapsedMinutes(minutes * 60, currentRemaining);
    finishingRef.current = true;
    setSaving(true);
    try {
      await saveFocusSession({ minutes: elapsedMinutes, startedAt: started, playlistId: playlistId ?? null });
      setSessions(await listFocusSessions(20));
      setFeedback(`Sessão de ${elapsedMinutes} min registrada.`);
      uiFeedback('success', useSettingsStore.getState().values);
    } catch (err) {
      uiFeedback('error', useSettingsStore.getState().values);
      setFeedback(err instanceof Error ? err.message : 'Não foi possível registrar a sessão.');
    } finally {
      finishingRef.current = false;
      setSaving(false);
      startedAtRef.current = null;
      setRemaining(minutes * 60);
    }
  };

  const reset = () => {
    setRunning(false);
    startedAtRef.current = null;
    deadlineRef.current = null;
    setRemaining(minutes * 60);
    setFeedback(null);
  };

  return (
    <section className="card p-4" aria-label="Sessão de foco">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[13px] font-medium"><Timer className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Sessão de foco</p>
        <span className="text-[10.5px] text-[var(--text-soft)]">Hoje {totals.today} min · semana {totals.week} min</span>
      </div>

      <p className="mt-1 text-center text-3xl font-semibold tabular" aria-live="polite">{clock(remaining)}</p>

      <div className="mt-2 flex justify-center gap-1.5">
        {PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            className={cn('chip !min-h-8 !px-3 !text-xs', minutes === value && 'chip-active')}
            aria-pressed={minutes === value}
            onClick={() => setPreset(value)}
            disabled={running || Boolean(startedAtRef.current)}
          >
            {value} min
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {running ? (
          <button className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={pause}>
            <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pausar
          </button>
        ) : (
          <button className="btn-primary !min-h-9 !px-3 !text-xs" onClick={start} disabled={saving}>
            <Play className="h-3.5 w-3.5" aria-hidden="true" /> {startedAtRef.current ? 'Continuar' : 'Começar'}
          </button>
        )}
        <button className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void finish(true)} disabled={saving || (!startedAtRef.current && remaining === minutes * 60)}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" /> Encerrar e salvar
        </button>
        <button className="btn-ghost !min-h-9 !px-3 !text-xs" onClick={reset} disabled={saving}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Zerar
        </button>
      </div>

      {feedback && <p className="mt-2 text-center text-[11.5px] text-[var(--ok)]" role="status">{feedback}</p>}
      <p className="mt-2 text-center text-[10.5px] leading-4 text-[var(--text-soft)]">
        O timer não bloqueia outros apps nem avisa com o app fechado. Só conta o tempo que você deixou rodando aqui.
      </p>
    </section>
  );
}
