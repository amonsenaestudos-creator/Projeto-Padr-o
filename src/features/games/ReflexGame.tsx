import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Timer, Trophy } from 'lucide-react';
import { REFLEX_BAND_LABEL, REFLEX_ROUNDS, reflexAverage, reflexBand, reflexDelay } from '@/services/miniGames';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (average: number) => void;
}

type Phase = 'idle' | 'waiting' | 'go' | 'early' | 'round-result' | 'done';

/**
 * Tempo de reação em 5 rodadas.
 *
 * A área inteira é um botão, então funciona com toque, clique, Enter e espaço.
 * O atraso é aleatório a cada rodada para não dar para "decorar" o ritmo.
 */
export function ReflexGame({ best, onFinish }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const [lastRound, setLastRound] = useState<number | null>(null);
  const goAt = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const finishRef = useRef(false);

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (phase !== 'waiting') return;
    timer.current = window.setTimeout(() => {
      goAt.current = performance.now();
      setPhase('go');
    }, reflexDelay());
    return clearTimer;
  }, [phase]);

  const startRound = useCallback(() => {
    clearTimer();
    goAt.current = null;
    setLastRound(null);
    setPhase('waiting');
  }, []);

  const average = reflexAverage(times);

  useEffect(() => {
    if (times.length < REFLEX_ROUNDS || finishRef.current || average === null) return;
    finishRef.current = true;
    onFinish(average);
  }, [average, onFinish, times.length]);

  const handleArea = () => {
    if (phase === 'idle' || phase === 'round-result') {
      startRound();
      return;
    }
    if (phase === 'waiting') {
      clearTimer();
      goAt.current = null;
      setPhase('early');
      return;
    }
    if (phase !== 'go') return;
    const startedAt = goAt.current;
    goAt.current = null;
    if (startedAt === null) return;
    const ms = Math.round(performance.now() - startedAt);
    const nextTimes = [...times, ms];
    setTimes(nextTimes);
    setLastRound(ms);
    setPhase('round-result');
    if (nextTimes.length >= REFLEX_ROUNDS) setPhase('done');
  };

  const reset = () => {
    clearTimer();
    goAt.current = null;
    finishRef.current = false;
    setTimes([]);
    setLastRound(null);
    setPhase('idle');
  };

  const areaClass = cn(
    'mt-3 flex w-full flex-col items-center justify-center gap-2 rounded-[16px] border px-4 py-10 text-center transition-colors',
    phase === 'go'
      ? 'border-transparent bg-[var(--accent)] text-[var(--accent-contrast)]'
      : phase === 'waiting'
        ? 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
        : phase === 'early'
          ? 'border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]'
          : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--text)]',
  );

  const message =
    phase === 'idle' ? 'Toque para começar'
      : phase === 'waiting' ? 'Espere o verde'
        : phase === 'go' ? 'Toque agora'
          : phase === 'early' ? 'Cedo demais. Espere o verde de verdade.'
            : phase === 'done' ? 'Fim das 5 rodadas'
              : `Sua marca: ${lastRound} ms`;

  const hint =
    phase === 'waiting' ? 'Não vale antecipar: toque só quando a área ficar verde.'
      : phase === 'go' ? 'Sem pensar, só reagir.'
        : phase === 'early' ? 'A rodada voltou para o começo. Sem pressa.'
          : phase === 'round-result' ? `Rodada ${times.length} de ${REFLEX_ROUNDS}. Toque para a próxima.`
            : phase === 'done' ? 'Média abaixo. Quanto menor, melhor.'
              : `São ${REFLEX_ROUNDS} rodadas. Espera aleatória entre 1,2 s e 3,5 s.`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          Rodada {Math.min(times.length + (phase === 'done' ? 0 : 1), REFLEX_ROUNDS)} de {REFLEX_ROUNDS}
          {average !== null && phase === 'done' ? ` · média de ${average} ms` : ''}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={reset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Recomeçar
        </button>
      </div>

      {phase === 'done' ? (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <p className="text-sm font-semibold">
            Média de {average} ms · {average === null ? '' : REFLEX_BAND_LABEL[reflexBand(average)]}
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {times.map((time, index) => (
              <li key={`${time}-${index}`} className="chip !min-h-7 !px-2 !text-[11px] tabular">{index + 1}ª: {time} ms</li>
            ))}
          </ul>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={() => { reset(); startRound(); }}>
            <Timer className="h-4 w-4" aria-hidden="true" /> Jogar de novo
          </button>
        </div>
      ) : (
        <button type="button" className={areaClass} onClick={handleArea} aria-live="polite">
          <span className="text-lg font-semibold">{message}</span>
          <span className={cn('max-w-[42ch] text-xs leading-5', phase === 'go' ? 'opacity-85' : 'text-[var(--text-muted)]')}>
            {hint}
          </span>
        </button>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {best ? `Seu melhor: ${best} ms · ${REFLEX_BAND_LABEL[reflexBand(best)]}` : 'Sem recorde ainda'}
        </span>
        {times.length > 0 && phase !== 'done' && (
          <span className="tabular">{times.map((time) => `${time} ms`).join(' · ')}</span>
        )}
      </div>
    </div>
  );
}
