import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cloud, Droplet, Flame, Heart, Leaf, Moon, RotateCcw, Star, Sun, Trophy } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  MEMORY_PAIR_LABEL, MEMORY_TOTAL_PAIRS, memoryDeck, type MemoryCard, type MemoryPairKey, type MemoryScore,
} from '@/services/miniGames';
import { cn } from '@/utils/date';

const PAIR_ICON: Record<MemoryPairKey, LucideIcon> = {
  sol: Sun, lua: Moon, folha: Leaf, estrela: Star, coracao: Heart, nuvem: Cloud, fogo: Flame, gota: Droplet,
};

interface Props {
  best: MemoryScore | null;
  onFinish: (score: MemoryScore) => void;
}

const formatSeconds = (seconds: number) => `${seconds.toFixed(1).replace('.', ',')} s`;

/** Jogo da memória com 8 pares. Cada carta é um botão: funciona no toque e no teclado. */
export function MemoryGame({ best, onFinish }: Props) {
  const [deck, setDeck] = useState<MemoryCard[]>(() => memoryDeck());
  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<MemoryPairKey[]>([]);
  const [moves, setMoves] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [locked, setLocked] = useState(false);
  const [finished, setFinished] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const finishRef = useRef(false);

  const clearHideTimer = () => {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  useEffect(() => clearHideTimer, []);

  useEffect(() => {
    if (startedAt === null || finished) return;
    const id = window.setInterval(() => {
      setElapsed((Date.now() - startedAt) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [startedAt, finished]);

  const reset = useCallback(() => {
    clearHideTimer();
    setDeck(memoryDeck());
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setStartedAt(null);
    setElapsed(0);
    setLocked(false);
    setFinished(false);
    finishRef.current = false;
  }, []);

  const flip = (card: MemoryCard) => {
    if (locked || finished) return;
    if (flipped.includes(card.id) || matched.includes(card.key)) return;
    if (startedAt === null) setStartedAt(Date.now());
    const next = [...flipped, card.id];
    setFlipped(next);
    if (next.length < 2) return;

    setMoves((value) => value + 1);
    const [firstId, secondId] = next;
    const first = deck.find((item) => item.id === firstId);
    const second = deck.find((item) => item.id === secondId);
    if (first && second && first.key === second.key) {
      setMatched((keys) => (keys.includes(first.key) ? keys : [...keys, first.key]));
      setFlipped([]);
      return;
    }
    setLocked(true);
    hideTimer.current = window.setTimeout(() => {
      setFlipped([]);
      setLocked(false);
    }, 780);
  };

  const seconds = useMemo(() => Math.round(elapsed * 10) / 10, [elapsed]);

  useEffect(() => {
    if (matched.length < MEMORY_TOTAL_PAIRS || finishRef.current) return;
    finishRef.current = true;
    setFinished(true);
    onFinish({ moves, seconds: Math.max(0.1, seconds) });
  }, [matched.length, moves, onFinish, seconds]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          {matched.length} de {MEMORY_TOTAL_PAIRS} pares · {moves} {moves === 1 ? 'jogada' : 'jogadas'} · {formatSeconds(seconds)}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={reset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Recomeçar
        </button>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2" role="group" aria-label="Cartas do jogo da memória">
        {deck.map((card, index) => {
          const revealed = flipped.includes(card.id) || matched.includes(card.key);
          const Icon = PAIR_ICON[card.key];
          const isMatched = matched.includes(card.key);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => flip(card)}
              disabled={finished || isMatched}
              aria-label={revealed ? `Carta ${index + 1}: ${MEMORY_PAIR_LABEL[card.key]}` : `Carta ${index + 1}, virada para baixo`}
              className={cn(
                'flex aspect-square items-center justify-center rounded-[12px] border transition-colors',
                revealed
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-soft)] hover:border-[var(--border-strong)]',
                isMatched && 'opacity-60',
              )}
            >
              {revealed ? (
                <Icon className="h-6 w-6" aria-hidden="true" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {best ? `Seu recorde: ${best.moves} jogadas em ${formatSeconds(best.seconds)}` : 'Sem recorde ainda'}
        </span>
      </div>

      {finished && (
        <p className="mt-3 rounded-[12px] bg-[var(--accent-soft)] px-3 py-2 text-[13px] text-[var(--text)]" role="status">
          Fechou o quadro em {moves} jogadas e {formatSeconds(seconds)}. {best && moves <= best.moves ? 'Novo recorde.' : 'Dá para tentar com menos jogadas.'}
        </p>
      )}
    </div>
  );
}
