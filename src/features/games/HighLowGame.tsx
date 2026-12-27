import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, Trophy } from 'lucide-react';
import { HIGH_LOW_ROUNDS, highLowCard, highLowCorrect } from '@/services/miniGames';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (hits: number) => void;
}

type Guess = 'higher' | 'lower';

interface Reveal {
  previous: number;
  next: number;
  choice: Guess;
  correct: boolean;
}

const CARD_LABEL: Record<number, string> = {
  1: 'Ás (1)', 11: 'Valete (11)', 12: 'Dama (12)', 13: 'Rei (13)',
};
const cardName = (value: number) => CARD_LABEL[value] ?? String(value);

function Card({ value, tone }: { value: number; tone?: 'ok' | 'bad' | 'accent' }) {
  return (
    <div className={cn(
      'flex h-24 w-16 flex-col items-center justify-center rounded-[12px] border-2 bg-[var(--bg-elev)] shadow-soft',
      tone === 'ok' ? 'border-[var(--ok)]' : tone === 'bad' ? 'border-[var(--danger)]' : tone === 'accent' ? 'border-[var(--accent)]' : 'border-[var(--border)]',
    )}>
      <span className="text-2xl font-semibold tabular">{value}</span>
      <span className="text-[10.5px] text-[var(--text-muted)]">{cardName(value)}</span>
    </div>
  );
}

/** Maior ou menor: 10 rodadas com cartas de 1 a 13. Empate conta como erro. */
export function HighLowGame({ best, onFinish }: Props) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [current, setCurrent] = useState<number | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [hits, setHits] = useState(0);
  const [round, setRound] = useState(0);
  const finishRef = useRef(false);

  useEffect(() => {
    if (phase !== 'done' || finishRef.current) return;
    finishRef.current = true;
    onFinish(hits);
  }, [hits, onFinish, phase]);

  const start = () => {
    finishRef.current = false;
    setPhase('playing');
    setCurrent(highLowCard());
    setReveal(null);
    setHits(0);
    setRound(0);
  };

  const guess = (choice: Guess) => {
    if (phase !== 'playing' || current === null) return;
    const drawn = highLowCard();
    const correct = highLowCorrect(choice, current, drawn);
    const nextHits = hits + (correct ? 1 : 0);
    const nextRound = round + 1;
    setReveal({ previous: current, next: drawn, choice, correct });
    setCurrent(drawn);
    setHits(nextHits);
    setRound(nextRound);
    if (nextRound >= HIGH_LOW_ROUNDS) setPhase('done');
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          Rodada {Math.min(round + (phase === 'playing' ? 1 : 0), HIGH_LOW_ROUNDS)} de {HIGH_LOW_ROUNDS}
          {phase !== 'idle' ? ` · ${hits} acerto${hits === 1 ? '' : 's'}` : ''}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={start}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {phase === 'idle' ? 'Preparar' : 'Recomeçar'}
        </button>
      </div>

      {phase === 'idle' && (
        <button type="button" className="mt-3 w-full rounded-[16px] border border-[var(--border)] bg-[var(--bg-muted)] px-4 py-8 text-center" onClick={start}>
          <span className="block text-lg font-semibold">Toque para começar</span>
          <span className="mt-1 block text-xs leading-5 text-[var(--text-muted)]">
            Uma carta de 1 a 13 aparece. Diga se a próxima é maior ou menor. São {HIGH_LOW_ROUNDS} rodadas; empate conta como erro.
          </span>
        </button>
      )}

      {phase !== 'idle' && current !== null && (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <div className="flex items-center justify-center gap-3" aria-live="polite">
            {reveal ? (
              <>
                <Card value={reveal.previous} />
                <span className="text-xs text-[var(--text-soft)]" aria-hidden="true">→</span>
                <Card value={reveal.next} tone={reveal.correct ? 'ok' : 'bad'} />
              </>
            ) : (
              <Card value={current} tone="accent" />
            )}
          </div>

          {phase === 'playing' && (
            <>
              {reveal && (
                <p className={cn('mt-3 text-center text-xs font-medium', reveal.correct ? 'text-[var(--ok)]' : 'text-[var(--danger)]')} aria-live="polite">
                  {reveal.correct
                    ? `Acertou: você disse ${reveal.choice === 'higher' ? 'maior' : 'menor'} e veio ${reveal.next}.`
                    : reveal.next === reveal.previous
                      ? `Empate (${reveal.next}) conta como erro.`
                      : `Errou: você disse ${reveal.choice === 'higher' ? 'maior' : 'menor'} e veio ${reveal.next}.`}
                </p>
              )}
              <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
                A próxima carta, comparada com <strong className="text-[var(--text)]">{current}</strong>, é:
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="A próxima carta é">
                <button type="button" className="btn-secondary !min-h-12 text-sm" onClick={() => guess('higher')}>
                  <ArrowUp className="h-4 w-4" aria-hidden="true" /> Maior que {current}
                </button>
                <button type="button" className="btn-secondary !min-h-12 text-sm" onClick={() => guess('lower')}>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" /> Menor que {current}
                </button>
              </div>
            </>
          )}

          {phase === 'done' && (
            <div className="mt-3 text-center" aria-live="polite">
              <p className="text-sm font-semibold">{hits} de {HIGH_LOW_ROUNDS} acertos</p>
              <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                {hits >= 8 ? 'Memória de baralho afiada.' : hits >= 5 ? 'Boa leitura das cartas.' : 'Sorte também conta. Vale outra.'}
              </p>
              <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={start}>
                Jogar de novo
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {best ? `Seu melhor: ${best} de ${HIGH_LOW_ROUNDS} acertos` : 'Sem recorde ainda'}
        </span>
        <span>Cartas de 1 a 13</span>
      </div>
    </div>
  );
}
