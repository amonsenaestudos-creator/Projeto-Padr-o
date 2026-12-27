import { useEffect, useRef, useState } from 'react';
import { Bomb, Flag, RotateCcw, Trophy } from 'lucide-react';
import {
  MINE_COLS, MINE_COUNT, MINE_ROWS, createEmptyMinesweeper, minesRemaining, placeMines, revealMine, toggleMineFlag,
  type MinesweeperState,
} from '@/services/puzzles';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (seconds: number) => void;
}

const NUMBER_COLOR = ['', 'text-sky-500', 'text-emerald-600', 'text-rose-500', 'text-indigo-500', 'text-amber-600', 'text-teal-500', 'text-fuchsia-500', 'text-slate-500'];

function emptyBoard(): MinesweeperState {
  return createEmptyMinesweeper(MINE_ROWS, MINE_COLS, MINE_COUNT);
}

/** Campo minado 9x9 com 10 minas. Clique abre; botão direito (ou modo bandeira) marca. */
export function MinesweeperGame({ best, onFinish }: Props) {
  const [state, setState] = useState<MinesweeperState>(emptyBoard);
  const [flagMode, setFlagMode] = useState(false);
  const [started, setStarted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const startRef = useRef<number | null>(null);
  const finishRef = useRef(false);

  useEffect(() => {
    if (!started || state.lost || state.won) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [started, state.lost, state.won]);

  const reset = () => {
    finishRef.current = false;
    startRef.current = null;
    setState(emptyBoard());
    setStarted(false);
    setSeconds(0);
  };

  /** Garante que o tabuleiro já tem minas (a primeira interação define o campo). */
  const ensureStarted = (safeIndex: number): MinesweeperState => {
    if (started) return state;
    startRef.current = Date.now();
    setStarted(true);
    return placeMines(state, safeIndex, Math.random);
  };

  const onOpen = (index: number) => {
    if (state.lost || state.won) return;
    if (flagMode) {
      setState(toggleMineFlag(ensureStarted(index), index));
      return;
    }
    const base = ensureStarted(index);
    if (base.flagged[index]) return;
    const next = revealMine(base, index);
    setState(next);
    if (next.won && !finishRef.current) {
      finishRef.current = true;
      const elapsed = startRef.current ? Math.max(1, Math.round((Date.now() - startRef.current) / 1000)) : Math.max(1, seconds);
      setSeconds(elapsed);
      onFinish(elapsed);
    }
  };

  const onFlag = (index: number, event: React.MouseEvent) => {
    event.preventDefault();
    if (state.lost || state.won) return;
    setState(toggleMineFlag(ensureStarted(index), index));
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          Tempo <strong className="text-[var(--text)] tabular">{seconds} s</strong>
          <span className="mx-1.5 text-[var(--border-strong)]">·</span>
          {minesRemaining(state)} mina{minesRemaining(state) === 1 ? '' : 's'} restante{minesRemaining(state) === 1 ? '' : 's'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={flagMode}
            onClick={() => setFlagMode((v) => !v)}
            className={cn('btn-secondary !min-h-9 !px-3 text-xs', flagMode && '!border-[var(--accent)] !bg-[var(--accent-muted)] !text-[var(--accent)]')}
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" /> {flagMode ? 'Bandeira ligada' : 'Modo bandeira'}
          </button>
          <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Recomeçar
          </button>
        </div>
      </div>

      <div
        className="mx-auto mt-3 grid w-full max-w-[360px] grid-cols-9 gap-[3px] rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-[5px]"
        role="grid"
        aria-label="Tabuleiro de campo minado"
      >
        {state.revealed.map((opened, i) => {
          const mine = state.mines[i];
          const showMine = opened && mine;
          const count = state.counts[i] ?? 0;
          const flagged = state.flagged[i];
          const showFlag = flagged && !opened;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              aria-label={`Linha ${Math.floor(i / MINE_COLS) + 1}, coluna ${(i % MINE_COLS) + 1}: ${opened ? (mine ? 'mina' : count === 0 ? 'vazia' : `${count} minas ao redor`) : flagged ? 'bandeira' : 'fechada'}`}
              disabled={opened || state.lost || state.won}
              onClick={() => onOpen(i)}
              onContextMenu={(e) => onFlag(i, e)}
              className={cn(
                'flex aspect-square items-center justify-center rounded-[6px] text-[13px] font-semibold tabular transition-colors sm:text-sm',
                opened
                  ? 'bg-[var(--bg-elev)]'
                  : 'border border-[var(--border-strong)] bg-[var(--bg-muted)] hover:bg-[var(--accent-muted)]',
                opened && mine && 'bg-[var(--danger)]/15',
                state.explodedAt === i && 'bg-[var(--danger)]',
              )}
            >
              {showMine ? (
                <Bomb className="h-4 w-4 text-[var(--danger)]" aria-hidden="true" />
              ) : opened ? (
                count > 0 ? <span className={NUMBER_COLOR[count]}>{count}</span> : ''
              ) : showFlag ? (
                <Flag className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              ) : ''}
            </button>
          );
        })}
      </div>

      {(state.won || state.lost) && (
        <div className="mx-auto mt-3 max-w-[360px] rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4" aria-live="polite">
          <p className="text-sm font-semibold">
            {state.won ? `Campo limpo em ${seconds} s!` : 'Boom! Você abriu uma mina.'}
          </p>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
            {state.won ? 'O recorde guarda o menor tempo.' : 'Sem problema: a primeira jogada nunca é mina. Tente de novo.'}
          </p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={reset}>
            <Bomb className="h-4 w-4" aria-hidden="true" /> Jogar de novo
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {best ? `Melhor tempo: ${best} s` : 'Sem recorde ainda'}
        </span>
        <span>9×9 com {MINE_COUNT} minas · botão direito ou “Modo bandeira” marca</span>
      </div>
    </div>
  );
}
