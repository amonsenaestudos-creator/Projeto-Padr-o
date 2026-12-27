import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown, Bomb, Calculator, Gamepad2, Grid2x2, Grid3x3, RotateCcw, Shuffle, Sparkles, SpellCheck, Swords, Trophy, Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  ANAGRAM_SECONDS, EMPTY_RECORDS, GAME_RECORDS_KEY, HIGH_LOW_ROUNDS, MATH_ROUND_SECONDS, REFLEX_BAND_LABEL, parseGameRecords,
  recordAnagram, recordHangman, recordHighLow, recordJokenpo, recordMath, recordMemory, recordMinesweeper, recordReflex, recordSequence, recordSudoku, reflexBand,
  serializeGameRecords, type GameRecords,
} from '@/services/miniGames';
import { MemoryGame } from '@/features/games/MemoryGame';
import { ReflexGame } from '@/features/games/ReflexGame';
import { MathGame } from '@/features/games/MathGame';
import { SimonGame } from '@/features/games/SimonGame';
import { HangmanGame } from '@/features/games/HangmanGame';
import { AnagramGame } from '@/features/games/AnagramGame';
import { JoKenPoGame } from '@/features/games/JoKenPoGame';
import { HighLowGame } from '@/features/games/HighLowGame';
import { SudokuGame } from '@/features/games/SudokuGame';
import { MinesweeperGame } from '@/features/games/MinesweeperGame';
import { cn } from '@/utils/date';

type GameId = 'memoria' | 'reflexo' | 'calculo' | 'sequencia' | 'forca' | 'anagrama' | 'jokenpo' | 'maior' | 'sudoku' | 'campo';

interface GameMeta {
  id: GameId;
  label: string;
  icon: LucideIcon;
  title: string;
  hint: string;
  record: (records: GameRecords) => string;
}

const games: GameMeta[] = [
  {
    id: 'memoria', label: 'Memória', icon: Gamepad2,
    title: 'Jogo da memória',
    hint: 'Oito pares escondidos. Menos jogadas e menos tempo é melhor.',
    record: (r) => (r.memory ? `${r.memory.moves} jogadas · ${r.memory.seconds.toFixed(1).replace('.', ',')} s` : 'Sem recorde'),
  },
  {
    id: 'reflexo', label: 'Reflexo', icon: Zap,
    title: 'Tempo de reflexo',
    hint: 'Cinco rodadas. Toque assim que a área ficar verde.',
    record: (r) => (r.reflex === null ? 'Sem recorde' : `${r.reflex} ms · ${REFLEX_BAND_LABEL[reflexBand(r.reflex)]}`),
  },
  {
    id: 'calculo', label: 'Cálculo', icon: Calculator,
    title: 'Cálculo em 60 segundos',
    hint: 'Soma, subtração e tabuada, com quatro alternativas por conta.',
    record: (r) => (r.math === null ? 'Sem recorde' : `${r.math} acertos em ${MATH_ROUND_SECONDS} s`),
  },
  {
    id: 'sequencia', label: 'Sequência', icon: Grid2x2,
    title: 'Sequência de padrão',
    hint: 'Olhe a ordem dos pads e repita. Cada acerto aumenta um passo.',
    record: (r) => (r.sequence === null ? 'Sem recorde' : `Nível ${r.sequence}`),
  },
  {
    id: 'forca', label: 'Forca', icon: SpellCheck,
    title: 'Forca',
    hint: 'Seis erros por palavra. Palavras sem acento, com dica.',
    record: (r) => (r.hangman === null ? 'Sem recorde' : `${r.hangman} palavra${r.hangman === 1 ? '' : 's'}`),
  },
  {
    id: 'anagrama', label: 'Anagrama', icon: Shuffle,
    title: 'Anagrama em 60 segundos',
    hint: 'Letras embaralhadas e uma dica. Digite a palavra certa.',
    record: (r) => (r.anagram === null ? 'Sem recorde' : `${r.anagram} palavra${r.anagram === 1 ? '' : 's'} em ${ANAGRAM_SECONDS} s`),
  },
  {
    id: 'jokenpo', label: 'Jokenpô', icon: Swords,
    title: 'Pedra, papel e tesoura',
    hint: 'Primeiro a três pontos contra o aparelho. Puro azar, sem internet.',
    record: (r) => (r.jokenpo ? `Vitória em ${r.jokenpo} rodada${r.jokenpo === 1 ? '' : 's'}` : 'Sem recorde'),
  },
  {
    id: 'maior', label: 'Maior ou menor', icon: ArrowUpDown,
    title: 'Maior ou menor',
    hint: `Dez cartas de 1 a 13. Diga se a próxima é maior ou menor; empate conta como erro.`,
    record: (r) => (r.highlow === null ? 'Sem recorde' : `${r.highlow} de ${HIGH_LOW_ROUNDS} acertos`),
  },
  {
    id: 'sudoku', label: 'Sudoku', icon: Grid3x3,
    title: 'Sudoku',
    hint: 'Grade 9×9 com solução única. Escolha a casa e toque no número; casas em vermelho repetem na linha, coluna ou bloco.',
    record: (r) => (r.sudoku === null ? 'Sem recorde' : `${Math.floor(r.sudoku / 60)}:${String(r.sudoku % 60).padStart(2, '0')}`),
  },
  {
    id: 'campo', label: 'Campo minado', icon: Bomb,
    title: 'Campo minado',
    hint: '9×9 com 10 minas. A primeira casa aberta nunca é mina; use o botão direito ou o modo bandeira para marcar.',
    record: (r) => (r.minesweeper === null ? 'Sem recorde' : `${r.minesweeper} s`),
  },
];

export function PlayPage() {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const [game, setGame] = useState<GameId>('memoria');
  const [confirmReset, setConfirmReset] = useState(false);

  const records = useMemo(() => parseGameRecords(values[GAME_RECORDS_KEY]), [values]);
  const save = (next: GameRecords) => { void setSetting(GAME_RECORDS_KEY, serializeGameRecords(next)); };
  const current = games.find((item) => item.id === game) ?? games[0]!;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pausa"
        title="Jogos"
        description="Dez jogos curtos que rodam no próprio aparelho, sem instalar, sem conta e sem internet. Servem para desligar a cabeça entre um bloco e outro, não para ocupar a tarde."
        actions={(
          <Link to="/lazer" className="btn-secondary">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Ver lista de lazer
          </Link>
        )}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="card p-4 md:p-5" aria-label="Jogo">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Escolher jogo">
            {games.map((item) => {
              const active = item.id === game;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGame(item.id)}
                  aria-pressed={active}
                  className={cn(
                    'flex min-h-[62px] flex-col items-start gap-1 rounded-[12px] border px-2.5 py-2 text-left transition-colors',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-muted)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
                    <Icon className={cn('h-3.5 w-3.5', active ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]')} aria-hidden="true" />
                    {item.label}
                  </span>
                  <span className="line-clamp-2 text-[10.5px] leading-[0.9rem] text-[var(--text-muted)]">{item.record(records)}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{current.title}</h2>
            <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">{current.hint}</p>
          </div>

          <div className="mt-4">
            {game === 'memoria' && (
              <MemoryGame best={records.memory} onFinish={(score) => save(recordMemory(records, score))} />
            )}
            {game === 'reflexo' && (
              <ReflexGame best={records.reflex} onFinish={(average) => save(recordReflex(records, average))} />
            )}
            {game === 'calculo' && (
              <MathGame best={records.math} onFinish={(score) => save(recordMath(records, score))} />
            )}
            {game === 'sequencia' && (
              <SimonGame best={records.sequence} onFinish={(level) => save(recordSequence(records, level))} />
            )}
            {game === 'forca' && (
              <HangmanGame best={records.hangman} onFinish={(solved) => save(recordHangman(records, solved))} />
            )}
            {game === 'anagrama' && (
              <AnagramGame best={records.anagram} onFinish={(solved) => save(recordAnagram(records, solved))} />
            )}
            {game === 'jokenpo' && (
              <JoKenPoGame best={records.jokenpo} onFinish={(rounds) => save(recordJokenpo(records, rounds))} />
            )}
            {game === 'maior' && (
              <HighLowGame best={records.highlow} onFinish={(hits) => save(recordHighLow(records, hits))} />
            )}
            {game === 'sudoku' && (
              <SudokuGame best={records.sudoku} onFinish={(sec) => save(recordSudoku(records, sec))} />
            )}
            {game === 'campo' && (
              <MinesweeperGame best={records.minesweeper} onFinish={(sec) => save(recordMinesweeper(records, sec))} />
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-4 md:p-5" aria-label="Seus recordes">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-[15px] font-semibold tracking-[-0.01em]">
                <Trophy className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Seus recordes
              </h2>
              <span className="text-[11.5px] text-[var(--text-soft)]">
                {records.plays} {records.plays === 1 ? 'partida' : 'partidas'}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5">
              {games.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-baseline justify-between gap-3 rounded-[9px] px-2 py-1.5',
                    item.id === game && 'bg-[var(--bg-subtle)]',
                  )}
                >
                  <dt className="text-[12.5px] text-[var(--text-muted)]">{item.label}</dt>
                  <dd className="text-right text-[12px] font-medium tabular">{item.record(records)}</dd>
                </div>
              ))}
            </dl>

            {confirmReset ? (
              <div className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[12px] leading-5 text-[var(--text-muted)]">Apagar os recordes dos dez jogos? Isso não desfaz nada além dos números.</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="btn-danger !min-h-9 !px-3 text-xs"
                    onClick={() => { save({ ...EMPTY_RECORDS }); setConfirmReset(false); }}
                  >
                    Apagar
                  </button>
                  <button type="button" className="btn-ghost !min-h-9 !px-3 text-xs" onClick={() => setConfirmReset(false)}>Cancelar</button>
                </div>
              </div>
            ) : (
              <button type="button" className="btn-ghost mt-3 !min-h-9 !px-3 text-xs" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Zerar recordes
              </button>
            )}
          </section>

          <section className="card p-4 md:p-5" aria-label="Sobre os jogos">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Como funciona</h2>
            <ul className="mt-2 space-y-2 text-[12.5px] leading-5 text-[var(--text-muted)]">
              <li>Tudo é calculado no aparelho, sem internet, conta ou placar online.</li>
              <li>Os recordes ficam na preferência <code className="rounded bg-[var(--bg-subtle)] px-1 text-[11.5px]">game_records</code> e entram no backup JSON.</li>
              <li>Nada aqui mede inteligência: reflexo, memória e atenção variam com sono, café e cansaço. Use como pausa, não como prova.</li>
              <li>O jogo de forca aceita o teclado físico além dos botões na tela.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
