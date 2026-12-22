import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Shuffle, SkipForward, Trophy } from 'lucide-react';
import { ANAGRAM_SECONDS, anagramSolved, pickAnagramWord, scrambleWord, type HangmanWord } from '@/services/miniGames';

interface Props {
  best: number | null;
  onFinish: (solved: number) => void;
}

type Phase = 'idle' | 'playing' | 'done';

interface Round {
  word: string;
  hint: string;
  mixed: string;
}

const makeRound = (exclude?: string): Round => {
  const picked: HangmanWord = pickAnagramWord(Math.random, exclude);
  return { word: picked.word, hint: picked.hint, mixed: scrambleWord(picked.word) };
};

/** Anagrama em 60 segundos: embaralha, a pessoa digita a palavra. */
export function AnagramGame({ best, onFinish }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [round, setRound] = useState<Round>(() => makeRound());
  const [guess, setGuess] = useState('');
  const [score, setScore] = useState(0);
  const [remaining, setRemaining] = useState(ANAGRAM_SECONDS);
  const [feedback, setFeedback] = useState<'ok' | 'erro' | null>(null);
  const finishRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === 'playing' && remaining === 0) setPhase('done');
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
    setRemaining(ANAGRAM_SECONDS);
    setRound(makeRound());
    setGuess('');
    setFeedback(null);
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const nextRound = () => {
    setRound(makeRound(round.word));
    setGuess('');
    setFeedback(null);
    inputRef.current?.focus();
  };

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (phase !== 'playing') return;
    if (!guess.trim()) return;
    if (anagramSolved(round.word, guess)) {
      setScore((value) => value + 1);
      setFeedback('ok');
      window.setTimeout(nextRound, 260);
      return;
    }
    setFeedback('erro');
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          {phase === 'idle' ? `${ANAGRAM_SECONDS} segundos, quantas palavras couberem`
            : phase === 'done' ? `Fim: ${score} palavra${score === 1 ? '' : 's'} resolvida${score === 1 ? '' : 's'}`
              : `${remaining}s · ${score} acerto${score === 1 ? '' : 's'}`}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={start}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {phase === 'playing' ? 'Reiniciar' : 'Começar'}
        </button>
      </div>

      {phase === 'idle' && (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <p className="text-sm leading-6 text-[var(--text-muted)]">
            Uma palavra embaralhada e uma dica. Digite a palavra certa antes do tempo acabar.
          </p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={start}>
            Jogar {ANAGRAM_SECONDS} segundos
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <>
          <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Dica</p>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">{round.hint}</p>
            <p className="mt-2 inline-flex items-center gap-2 text-2xl font-semibold tracking-[0.22em]">
              <Shuffle className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> {round.mixed}
            </p>
          </div>
          <form onSubmit={submit} className="mt-2 flex gap-2">
            <input
              ref={inputRef}
              className="input !min-h-11 text-base uppercase tracking-[0.06em]"
              value={guess}
              onChange={(event) => { setGuess(event.target.value); setFeedback(null); }}
              placeholder="Digite a palavra"
              aria-label="Palavra que você acha que é"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
            <button type="submit" className="btn-primary !min-h-11 shrink-0 !px-3 text-[13px]" disabled={!guess.trim()}>
              Enviar
            </button>
          </form>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]" role="status">
              {feedback === 'erro' ? 'Não é essa. Tenta de novo ou pula.' : feedback === 'ok' ? 'Isso!' : 'Enter envia a resposta.'}
            </p>
            <button type="button" className="btn-ghost !min-h-8 !px-2 text-[11.5px]" onClick={nextRound}>
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" /> Pular
            </button>
          </div>
        </>
      )}

      {phase === 'done' && (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
          <p className="text-sm font-semibold">{score} palavra{score === 1 ? '' : 's'} em {ANAGRAM_SECONDS} s</p>
          <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
            {best !== null && score > best ? 'Novo recorde.' : 'O recorde fica salvo neste aparelho.'}
          </p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={start}>Jogar de novo</button>
        </div>
      )}

      <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
        <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
        {best === null ? 'Sem recorde ainda' : `Seu recorde: ${best} palavra${best === 1 ? '' : 's'}`}
      </p>
    </div>
  );
}
