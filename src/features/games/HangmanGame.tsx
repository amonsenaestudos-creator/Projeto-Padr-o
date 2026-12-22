import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import {
  HANGMAN_ALPHABET, HANGMAN_MAX_ERRORS, hangmanSolved, hangmanWrongLetters, maskWord, pickHangmanWord, type HangmanWord,
} from '@/services/miniGames';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (solved: number) => void;
}

type Phase = 'playing' | 'won-round' | 'over';

/**
 * Forca com palavras do dia a dia do app.
 *
 * Seis erros por palavra. Acertou, conta ponto e vem outra. O teclado físico
 * também funciona, além dos botões (que existem para quem está no celular).
 */
export function HangmanGame({ best, onFinish }: Props) {
  const [round, setRound] = useState<HangmanWord>(() => pickHangmanWord());
  const [guessed, setGuessed] = useState<string[]>([]);
  const [solvedCount, setSolvedCount] = useState(0);
  const [phase, setPhase] = useState<Phase>('playing');
  const nextTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (nextTimer.current !== null) window.clearTimeout(nextTimer.current);
  }, []);

  const wrong = hangmanWrongLetters(round.word, guessed);
  const masked = maskWord(round.word, guessed);

  const guess = (letter: string) => {
    if (phase !== 'playing') return;
    const upper = letter.toUpperCase();
    if (!HANGMAN_ALPHABET.includes(upper) || guessed.includes(upper)) return;
    const next = [...guessed, upper];
    setGuessed(next);

    if (hangmanSolved(round.word, next)) {
      const total = solvedCount + 1;
      setSolvedCount(total);
      setPhase('won-round');
      nextTimer.current = window.setTimeout(() => {
        setRound(pickHangmanWord(Math.random, round.word));
        setGuessed([]);
        setPhase('playing');
      }, 950);
      return;
    }

    if (hangmanWrongLetters(round.word, next).length >= HANGMAN_MAX_ERRORS) {
      setPhase('over');
      onFinish(solvedCount);
    }
  };

  // Teclado físico: letra solta resolve a rodada.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!/^[a-zA-Z]$/.test(event.key)) return;
      guess(event.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const reset = () => {
    if (nextTimer.current !== null) window.clearTimeout(nextTimer.current);
    setRound(pickHangmanWord(Math.random, round.word));
    setGuessed([]);
    setSolvedCount(0);
    setPhase('playing');
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          {phase === 'over'
            ? `Fim de jogo com ${solvedCount} ${solvedCount === 1 ? 'palavra' : 'palavras'} acertada${solvedCount === 1 ? '' : 's'}. A palavra era ${round.word}.`
            : phase === 'won-round'
              ? `Isso, ${round.word}! Próxima…`
              : `Erros ${wrong.length} de ${HANGMAN_MAX_ERRORS} · ${solvedCount} acerto${solvedCount === 1 ? '' : 's'}`}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={reset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Recomeçar
        </button>
      </div>

      <div className="mt-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Dica</p>
        <p className="mt-1 text-[13px] text-[var(--text-muted)]">{round.hint}</p>
        <p className="mt-2 text-2xl font-semibold tabular tracking-[0.18em]">{masked}</p>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1.5 sm:grid-cols-9" role="group" aria-label="Letras">
        {HANGMAN_ALPHABET.map((letter) => {
          const used = guessed.includes(letter);
          const hit = used && round.word.includes(letter);
          return (
            <button
              key={letter}
              type="button"
              onClick={() => guess(letter)}
              disabled={used || phase !== 'playing'}
              aria-label={`Letra ${letter}`}
              className={cn(
                'flex min-h-[38px] items-center justify-center rounded-[9px] border text-[13px] font-semibold transition',
                hit && 'border-transparent bg-[var(--accent-soft)] text-[var(--accent)]',
                used && !hit && 'border-transparent bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]',
                !used && 'border-[var(--border)] bg-[var(--bg-elev)] hover:border-[var(--border-strong)]',
              )}
            >
              {letter}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> {best === null ? 'Sem recorde ainda' : `Seu recorde: ${best} palavra${best === 1 ? '' : 's'}`}
        </p>
        {phase === 'over' && (
          <button type="button" className="btn-primary !min-h-9 !px-3 text-xs" onClick={reset}>Jogar de novo</button>
        )}
      </div>
    </div>
  );
}
