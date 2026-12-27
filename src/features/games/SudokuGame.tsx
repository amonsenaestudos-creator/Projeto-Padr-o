import { useEffect, useMemo, useRef, useState } from 'react';
import { Delete, Grid3x3, RotateCcw, Trophy } from 'lucide-react';
import { generateSudoku, isSudokuSolved, sudokuConflicts } from '@/services/puzzles';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (seconds: number) => void;
}

function formatTime(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Sudoku 9x9 gerado no aparelho, com solução única. Toque numa casa e escolha o número. */
export function SudokuGame({ best, onFinish }: Props) {
  const [puzzle, setPuzzle] = useState(() => generateSudoku(Math.random, 40));
  const [board, setBoard] = useState<number[]>(() => [...puzzle.puzzle]);
  const [selected, setSelected] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const finishRef = useRef(false);

  useEffect(() => {
    if (finished) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [finished]);

  const conflicts = useMemo(() => sudokuConflicts(board), [board]);

  const reset = (nextPuzzle = puzzle) => {
    finishRef.current = false;
    setPuzzle(nextPuzzle);
    setBoard([...nextPuzzle.puzzle]);
    setSelected(null);
    setSeconds(0);
    setFinished(false);
  };

  const newGame = () => reset(generateSudoku(Math.random, 40));

  const place = (value: number) => {
    if (finished || selected === null) return;
    if (puzzle.puzzle[selected] !== 0) return;
    const next = [...board];
    next[selected] = value;
    setBoard(next);
    if (isSudokuSolved(next) && !finishRef.current) {
      finishRef.current = true;
      setFinished(true);
      onFinish(Math.max(1, seconds));
    }
  };

  const remaining = board.filter((v) => v === 0).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          Tempo <strong className="text-[var(--text)] tabular">{formatTime(seconds)}</strong>
          <span className="mx-1.5 text-[var(--border-strong)]">·</span>
          {finished ? 'Resolvido!' : `${remaining} casa${remaining === 1 ? '' : 's'} em branco`}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={newGame}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Novo jogo
        </button>
      </div>

      <div
        className="mx-auto mt-3 grid w-full max-w-[380px] grid-cols-9 overflow-hidden rounded-[12px] border-2 border-[var(--border-strong)] bg-[var(--bg-elev)]"
        role="grid"
        aria-label="Tabuleiro de Sudoku"
      >
        {board.map((value, i) => {
          const row = Math.floor(i / 9);
          const col = i % 9;
          const given = puzzle.puzzle[i] !== 0;
          const active = selected === i;
          const sameNumber = value !== 0 && selected !== null && board[selected] === value;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              aria-label={`Linha ${row + 1}, coluna ${col + 1}: ${value === 0 ? 'vazia' : value}`}
              aria-selected={active}
              disabled={finished}
              onClick={() => setSelected(i)}
              className={cn(
                'relative flex aspect-square items-center justify-center text-[15px] tabular transition-colors sm:text-base',
                col % 3 === 2 && col !== 8 && 'border-r-2 border-r-[var(--border-strong)]',
                row % 3 === 2 && row !== 8 && 'border-b-2 border-b-[var(--border-strong)]',
                given ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text)]' : 'font-medium text-[var(--accent)]',
                sameNumber && !active && 'bg-[var(--accent-muted)]',
                active && 'bg-[var(--accent-muted)] ring-2 ring-inset ring-[var(--accent)]',
                conflicts[i] && 'bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] text-[var(--danger)]',
              )}
            >
              {value === 0 ? '' : value}
            </button>
          );
        })}
      </div>

      <div className="mx-auto mt-3 grid max-w-[380px] grid-cols-5 gap-1.5" role="group" aria-label="Escolher número">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button
            key={n}
            type="button"
            disabled={finished || selected === null}
            onClick={() => place(n)}
            className="flex min-h-[44px] items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] text-base font-semibold tabular transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-muted)] disabled:opacity-40"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          disabled={finished || selected === null}
          onClick={() => place(0)}
          className="flex min-h-[44px] items-center justify-center gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-medium transition-colors hover:border-[var(--accent)] disabled:opacity-40"
          aria-label="Apagar casa selecionada"
        >
          <Delete className="h-4 w-4" aria-hidden="true" /> Apagar
        </button>
      </div>

      {finished && (
        <div className="mx-auto mt-3 max-w-[380px] rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4" aria-live="polite">
          <p className="text-sm font-semibold">Sudoku resolvido em {formatTime(seconds)}!</p>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">O recorde guarda o menor tempo.</p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={newGame}>
            <Grid3x3 className="h-4 w-4" aria-hidden="true" /> Jogar outro
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {best ? `Melhor tempo: ${formatTime(best)}` : 'Sem recorde ainda'}
        </span>
        <span>Casas em vermelho repetem número na linha, coluna ou bloco</span>
      </div>
    </div>
  );
}
