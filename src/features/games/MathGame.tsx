import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { MATH_ROUND_SECONDS, makeMathQuestion, mathScoreLabel, type MathQuestion } from '@/services/miniGames';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (score: number) => void;
}

type Phase = 'idle' | 'playing' | 'done';

/**
 * Contas de cabeça em 60 segundos.
 *
 * Quatro alternativas grandes em vez de teclado numérico: resolve no celular
 * sem abrir o teclado e dá para responder só com Tab + Enter no computador.
 */
export function MathGame({ best, onFinish }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [question, setQuestion] = useState<MathQuestion>(() => makeMathQuestion());
  const [score, setScore] = useState(0);
  const [remaining, setRemaining] = useState(MATH_ROUND_SECONDS);
  const [wrong, setWrong] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const finishRef = useRef(false);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing' || remaining > 0) return;
    setPhase('done');
  }, [phase, remaining]);

  useEffect(() => {
    if (phase !== 'done' || finishRef.current) return;
    finishRef.current = true;
    onFinish(score);
  }, [onFinish, phase, score]);

  const start = () => {
    finishRef.current = false;
    setPhase('playing');
    setScore(0);
    setRemaining(MATH_ROUND_SECONDS);
    setStreak(0);
    setBestStreak(0);
    setWrong(null);
    setQuestion(makeMathQuestion());
  };

  const answer = (value: number) => {
    if (phase !== 'playing') return;
    if (value === question.answer) {
      setScore((current) => current + 1);
      setStreak((current) => {
        const next = current + 1;
        setBestStreak((top) => Math.max(top, next));
        return next;
      });
      setWrong(null);
      setQuestion(makeMathQuestion());
      return;
    }
    setWrong(value);
    setStreak(0);
    window.setTimeout(() => {
      setWrong(null);
      setQuestion(makeMathQuestion());
    }, 520);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          {phase === 'idle' ? `${MATH_ROUND_SECONDS} segundos, quantas contas couberem` : `${remaining}s · ${score} acerto${score === 1 ? '' : 's'} · sequência ${streak}`}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={start}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {phase === 'playing' ? 'Reiniciar' : 'Começar'}
        </button>
      </div>

      {phase === 'idle' && (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <p className="text-sm leading-6 text-[var(--text-muted)]">
            Soma, subtração e tabuada até 12, sempre com quatro opções. Acerte o máximo em um minuto.
          </p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={start}>
            Jogar {MATH_ROUND_SECONDS} segundos
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <>
          <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-6 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Quanto é</p>
            <p className="mt-1 text-3xl font-semibold tabular tracking-[-0.02em]">{question.prompt}</p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {question.options.map((option) => {
              const isWrong = wrong === option;
              return (
                <button
                  key={`${question.prompt}-${option}`}
                  type="button"
                  onClick={() => answer(option)}
                  className={cn(
                    'min-h-[52px] rounded-[12px] border text-lg font-semibold tabular transition-colors',
                    isWrong
                      ? 'border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]'
                      : 'border-[var(--border)] bg-[var(--bg-elev)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
                  )}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </>
      )}

      {phase === 'done' && (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <p className="text-sm font-semibold">{mathScoreLabel(score)}</p>
          <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
            Melhor sequência: {bestStreak}. {best !== null && score > best ? 'Novo recorde.' : 'O recorde fica salvo neste aparelho.'}
          </p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={start}>
            Jogar de novo
          </button>
        </div>
      )}

      <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
        {best === null ? 'Sem recorde ainda' : `Seu recorde: ${mathScoreLabel(best)}`}
      </p>
    </div>
  );
}
