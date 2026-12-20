import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { listFocusSessions, saveFocusSession, summarizeFocus, type FocusSession } from '@/services/focus';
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
 * Não bloqueia aplicativos, não notifica com o app fechado e não altera tarefas.
 * Ao terminar, registra a sessão (minutos reais), e nada mais.
 */
export function FocusTimer({ playlistId }: { playlistId?: string | null }) {
  const [minutes, setMinutes] = useState(25);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const startedAtRef = useRef<string | null>(null);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => summarizeFocus(sessions, todayISO()), [sessions]);

  useEffect(() => {
    void listFocusSessions(20).then(setSessions).catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (remaining !== 0 || !startedAtRef.current) return;
    void finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const setPreset = (value: number) => {
    if (running) return;
    setMinutes(value);
    setRemaining(value * 60);
    setFeedback(null);
  };

  const start = () => {
    if (remaining === 0) setRemaining(minutes * 60);
    if (!startedAtRef.current) startedAtRef.current = new Date().toISOString();
    setRunning(true);
    setFeedback(null);
    uiFeedback('start', useSettingsStore.getState().values);
  };

  const finish = async (save: boolean) => {
    setRunning(false);
    const started = startedAtRef.current;
    if (!save || !started) { startedAtRef.current = null; return; }
    const elapsedMinutes = Math.max(1, Math.round((minutes * 60 - remaining) / 60));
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
      setSaving(false);
      startedAtRef.current = null;
      setRemaining(minutes * 60);
    }
  };

  const reset = () => {
    setRunning(false);
    startedAtRef.current = null;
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
            disabled={running}
          >
            {value} min
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {running ? (
          <button className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => { setRunning(false); uiFeedback('pause', useSettingsStore.getState().values); }}>
            <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pausar
          </button>
        ) : (
          <button className="btn-primary !min-h-9 !px-3 !text-xs" onClick={start}>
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
