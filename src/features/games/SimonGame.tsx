import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { SIMON_PAD_LABEL, SIMON_PADS, nextSimonSequence, simonScoreLabel, type SimonPad } from '@/services/miniGames';
import { cn } from '@/utils/date';

interface Props {
  best: number | null;
  onFinish: (level: number) => void;
}

type Phase = 'idle' | 'showing' | 'input' | 'over';

const PAD_COLOR: Record<SimonPad, string> = {
  verde: 'var(--ok)',
  amarelo: 'var(--warn)',
  azul: 'var(--info)',
  vermelho: 'var(--danger)',
};

/**
 * Sequência de padrão (estilo "genius").
 *
 * Mostra o padrão, a pessoa repete. Cada acerto aumenta um passo. Funciona no
 * toque e no teclado porque cada pad é um botão de verdade. Sem som: quem quiser
 * silêncio total consegue jogar.
 */
export function SimonGame({ best, onFinish }: Props) {
  const [sequence, setSequence] = useState<SimonPad[]>([]);
  const [position, setPosition] = useState(0);
  const [highlight, setHighlight] = useState<SimonPad | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  useEffect(() => clearTimers, []);

  const show = (seq: SimonPad[]) => {
    clearTimers();
    setPhase('showing');
    setPosition(0);
    setHighlight(null);
    seq.forEach((pad, index) => {
      const start = 420 + index * 620;
      timers.current.push(window.setTimeout(() => setHighlight(pad), start));
      timers.current.push(window.setTimeout(() => setHighlight(null), start + 380));
    });
    timers.current.push(window.setTimeout(() => {
      setHighlight(null);
      setPhase('input');
    }, 460 + seq.length * 620));
  };

  const start = () => {
    const first = nextSimonSequence([], Math.random);
    setSequence(first);
    show(first);
  };

  const reset = () => {
    clearTimers();
    setSequence([]);
    setPosition(0);
    setHighlight(null);
    setPhase('idle');
  };

  const tap = (pad: SimonPad) => {
    if (phase !== 'input') return;
    if (sequence[position] !== pad) {
      clearTimers();
      setPhase('over');
      onFinish(Math.max(0, sequence.length - 1));
      return;
    }
    setHighlight(pad);
    timers.current.push(window.setTimeout(() => setHighlight(null), 180));
    const nextPosition = position + 1;
    if (nextPosition < sequence.length) {
      setPosition(nextPosition);
      return;
    }
    const longer = nextSimonSequence(sequence, Math.random);
    setSequence(longer);
    timers.current.push(window.setTimeout(() => show(longer), 640));
  };

  const level = sequence.length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--text-muted)]" aria-live="polite">
          {phase === 'idle' ? 'Toque em começar e observe a ordem'
            : phase === 'showing' ? `Olhe o padrão (nível ${level})`
              : phase === 'input' ? `Sua vez: ${position} de ${level}`
                : `Fim. Você chegou ao nível ${Math.max(0, level - 1)}`}
        </p>
        <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={reset}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Recomeçar
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Pads da sequência">
        {SIMON_PADS.map((pad) => {
          const lit = highlight === pad;
          return (
            <button
              key={pad}
              type="button"
              onClick={() => tap(pad)}
              disabled={phase !== 'input'}
              aria-label={`Pad ${SIMON_PAD_LABEL[pad]}`}
              className={cn(
                'flex h-20 items-center justify-center rounded-[14px] border text-[12.5px] font-semibold transition disabled:cursor-default',
                lit ? 'border-transparent text-white' : 'border-[var(--border)] text-[var(--text-soft)]',
              )}
              style={{
                background: lit ? PAD_COLOR[pad] : `color-mix(in srgb, ${PAD_COLOR[pad]} 12%, transparent)`,
                opacity: phase === 'showing' && !lit ? 0.55 : 1,
              }}
            >
              {SIMON_PAD_LABEL[pad]}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> {best === null ? 'Sem recorde ainda' : `Seu recorde: ${simonScoreLabel(best)}`}
        </p>
        {(phase === 'idle' || phase === 'over') && (
          <button type="button" className="btn-primary !min-h-9 !px-3 text-xs" onClick={start}>
            {phase === 'over' ? 'Jogar de novo' : 'Começar'}
          </button>
        )}
      </div>
    </div>
  );
}
