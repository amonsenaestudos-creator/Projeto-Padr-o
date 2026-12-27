import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Swords, Trophy } from 'lucide-react';
import { RPS_LABEL, RPS_MOVES, RPS_TARGET_WINS, rpsCpuMove, rpsWinner, type RpsMove } from '@/services/miniGames';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (rounds: number) => void;
}

interface RoundResult {
  player: RpsMove;
  cpu: RpsMove;
  result: 'player' | 'cpu' | 'tie';
}

/** Pedra, papel e tesoura contra o aparelho: primeiro a 3 pontos. Puro azar, zero internet. */
export function JoKenPoGame({ best, onFinish }: Props) {
  const [playerWins, setPlayerWins] = useState(0);
  const [cpuWins, setCpuWins] = useState(0);
  const [rounds, setRounds] = useState(0);
  const [history, setHistory] = useState<RoundResult[]>([]);
  const [finished, setFinished] = useState<'win' | 'lose' | null>(null);
  const finishRef = useRef(false);

  useEffect(() => {
    if (!finished || finishRef.current) return;
    finishRef.current = true;
    if (finished === 'win') onFinish(rounds);
  }, [finished, onFinish, rounds]);

  const play = (move: RpsMove) => {
    if (finished) return;
    const cpu = rpsCpuMove();
    const result = rpsWinner(move, cpu);
    const nextPlayer = playerWins + (result === 'player' ? 1 : 0);
    const nextCpu = cpuWins + (result === 'cpu' ? 1 : 0);
    const nextRounds = rounds + 1;
    setPlayerWins(nextPlayer);
    setCpuWins(nextCpu);
    setRounds(nextRounds);
    setHistory((prev) => [{ player: move, cpu, result }, ...prev].slice(0, 8));
    if (nextPlayer >= RPS_TARGET_WINS) setFinished('win');
    else if (nextCpu >= RPS_TARGET_WINS) setFinished('lose');
  };

  const reset = () => {
    finishRef.current = false;
    setPlayerWins(0);
    setCpuWins(0);
    setRounds(0);
    setHistory([]);
    setFinished(null);
  };

  const last = history[0];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          Você <strong className="text-[var(--text)]">{playerWins}</strong> × <strong className="text-[var(--text)]">{cpuWins}</strong> aparelho
          {rounds > 0 ? ` · rodada ${rounds}` : ''}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={reset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Recomeçar
        </button>
      </div>

      {finished ? (
        <div className="mt-3 rounded-[16px] border border-[var(--border)] bg-[var(--bg-subtle)] p-4" aria-live="polite">
          <p className="text-sm font-semibold">
            {finished === 'win' ? `Você venceu em ${rounds} rodada${rounds === 1 ? '' : 's'}!` : 'O aparelho levou essa. Tente de novo.'}
          </p>
          <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
            {finished === 'win' ? 'O recorde guarda a vitória com menos rodadas.' : 'Sem problema: é só sorte, não mede habilidade.'}
          </p>
          <button type="button" className="btn-primary mt-3 !min-h-10 text-[13px]" onClick={reset}>
            <Swords className="h-4 w-4" aria-hidden="true" /> Jogar de novo
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Escolha sua jogada">
          {RPS_MOVES.map((move) => (
            <button
              key={move}
              type="button"
              onClick={() => play(move)}
              className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[14px] border border-[var(--border)] bg-[var(--bg-subtle)] text-sm font-semibold transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-muted)]"
            >
              {RPS_LABEL[move]}
            </button>
          ))}
        </div>
      )}

      {last && (
        <p className={cn(
          'mt-3 rounded-[12px] px-3 py-2 text-xs leading-5',
          last.result === 'player' ? 'bg-[var(--accent-muted)] text-[var(--accent)]'
            : last.result === 'cpu' ? 'bg-[var(--bg-muted)] text-[var(--text-muted)]'
              : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]',
        )} aria-live="polite">
          Você jogou {RPS_LABEL[last.player].toLowerCase()} e o aparelho {RPS_LABEL[last.cpu].toLowerCase()} —{' '}
          {last.result === 'player' ? 'ponto seu.' : last.result === 'cpu' ? 'ponto do aparelho.' : 'empate, joga de novo.'}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {best ? `Melhor vitória: ${best} rodada${best === 1 ? '' : 's'}` : 'Sem recorde ainda'}
        </span>
        <span>Primeiro a {RPS_TARGET_WINS} pontos</span>
      </div>
    </div>
  );
}
