import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Gamepad2, RotateCcw, Sparkles, Trophy, Zap } from 'lucide-react';
import { PageHeader, Segmented, type SegmentedOption } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';
import {
  EMPTY_RECORDS, GAME_RECORDS_KEY, MATH_ROUND_SECONDS, REFLEX_BAND_LABEL, parseGameRecords,
  recordMath, recordMemory, recordReflex, reflexBand, serializeGameRecords, type GameRecords,
} from '@/services/miniGames';
import { MemoryGame } from '@/features/games/MemoryGame';
import { ReflexGame } from '@/features/games/ReflexGame';
import { MathGame } from '@/features/games/MathGame';
import { cn } from '@/utils/date';

type GameId = 'memoria' | 'reflexo' | 'calculo';

const TABS: ReadonlyArray<SegmentedOption<GameId>> = [
  { value: 'memoria', label: 'Memória', icon: Gamepad2 },
  { value: 'reflexo', label: 'Reflexo', icon: Zap },
  { value: 'calculo', label: 'Cálculo', icon: Calculator },
];

const TITLES: Record<GameId, { title: string; hint: string }> = {
  memoria: { title: 'Jogo da memória', hint: 'Oito pares escondidos. Menos jogadas e menos tempo é melhor.' },
  reflexo: { title: 'Tempo de reflexo', hint: 'Cinco rodadas. Toque assim que a área ficar verde.' },
  calculo: { title: 'Cálculo em 60 segundos', hint: 'Soma, subtração e tabuada, com quatro alternativas por conta.' },
};

export function PlayPage() {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const [game, setGame] = useState<GameId>('memoria');
  const [confirmReset, setConfirmReset] = useState(false);

  const records = useMemo(() => parseGameRecords(values[GAME_RECORDS_KEY]), [values]);
  const save = (next: GameRecords) => { void setSetting(GAME_RECORDS_KEY, serializeGameRecords(next)); };

  const memoryLabel = records.memory
    ? `${records.memory.moves} jogadas · ${records.memory.seconds.toFixed(1).replace('.', ',')} s`
    : 'Sem recorde';
  const reflexLabel = records.reflex === null ? 'Sem recorde' : `${records.reflex} ms · ${REFLEX_BAND_LABEL[reflexBand(records.reflex)]}`;
  const mathLabel = records.math === null ? 'Sem recorde' : `${records.math} acertos em ${MATH_ROUND_SECONDS} s`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pausa"
        title="Jogos"
        description="Três jogos curtos que rodam no próprio aparelho. Servem para desligar a cabeça entre um bloco e outro, não para ocupar a tarde."
        actions={(
          <Link to="/lazer" className="btn-secondary">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Ver lista de lazer
          </Link>
        )}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="card p-4 md:p-5" aria-label="Jogo">
          <Segmented options={TABS} value={game} onChange={setGame} label="Escolher jogo" />
          <div className="mt-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{TITLES[game].title}</h2>
            <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">{TITLES[game].hint}</p>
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
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-4 md:p-5" aria-label="Seus recordes">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-[15px] font-semibold tracking-[-0.01em]">
                <Trophy className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Seus recordes
              </h2>
              <span className="text-[11.5px] text-[var(--text-soft)]">{records.plays} {records.plays === 1 ? 'partida' : 'partidas'}</span>
            </div>
            <dl className="mt-3 space-y-2.5">
              {[
                { term: 'Memória', detail: memoryLabel, active: game === 'memoria' },
                { term: 'Reflexo', detail: reflexLabel, active: game === 'reflexo' },
                { term: 'Cálculo', detail: mathLabel, active: game === 'calculo' },
              ].map((row) => (
                <div
                  key={row.term}
                  className={cn(
                    'flex items-baseline justify-between gap-3 rounded-[10px] px-2 py-1.5',
                    row.active && 'bg-[var(--bg-subtle)]',
                  )}
                >
                  <dt className="text-[12.5px] text-[var(--text-muted)]">{row.term}</dt>
                  <dd className="text-right text-[12.5px] font-medium tabular">{row.detail}</dd>
                </div>
              ))}
            </dl>

            {confirmReset ? (
              <div className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
                <p className="text-[12px] leading-5 text-[var(--text-muted)]">Apagar os recordes dos três jogos? Isso não desfaz nada além dos números.</p>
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
              <li>Nada aqui mede inteligência: reflexo varia com sono, café e cansaço. Use como pausa, não como prova.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
