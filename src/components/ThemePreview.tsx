import type { CSSProperties } from 'react';
import { Check, Plus } from 'lucide-react';
import { previewStyleVars, type Customization, type ThemeDef } from '@/services/customization';
import { cn } from '@/utils/date';

/**
 * Prévia real e isolada de um tema: sidebar, painel, cartões de tarefas,
 * agenda, hábitos, gráfico, botões e menu — usando as mesmas variáveis CSS
 * do app, porém restritas ao contêiner (não altera o tema ativo).
 */
export function ThemePreview({ theme, customization, compact = false }: { theme: ThemeDef; customization?: Customization; compact?: boolean }) {
  const vars = previewStyleVars(theme, customization) as CSSProperties;
  const dark = theme.mode === 'dark';
  return (
    <div
      className={cn('theme-preview overflow-hidden rounded-[18px] border border-[var(--border)]', compact ? 'p-2.5' : 'p-3.5')}
      style={vars}
      data-cards={theme.style.cards}
      data-buttons={theme.style.buttons}
      data-shadows={theme.style.shadow}
      data-theme={theme.id}
      aria-hidden="true"
    >
      <div className="flex gap-2.5">
        {!compact && (
          <aside className="hidden w-[92px] shrink-0 flex-col gap-1 rounded-[14px] border border-[var(--border)] bg-[var(--bg-elev)] p-2 sm:flex">
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--accent)]">
              <span className="inline-block h-3 w-3 rounded-md bg-[var(--accent)]" /> Rotina
            </span>
            {['Meu dia', 'Tarefas', 'Agenda', 'Hábitos', 'Finanças'].map((item, i) => (
              <span key={item} className={cn('truncate rounded-lg px-1.5 py-1 text-[9.5px]', i === 0 ? 'bg-[var(--accent-muted)] font-semibold text-[var(--accent)]' : 'text-[var(--text-muted)]')}>{item}</span>
            ))}
            <span className="mt-1 rounded-lg border border-[var(--border)] px-1.5 py-1 text-[9px] text-[var(--text-soft)]">Menu ▾</span>
          </aside>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div className={cn('rounded-[14px] border border-[var(--border)] p-2.5', dark ? 'bg-[var(--bg-elev)]' : 'bg-[var(--hero-grad,var(--bg-elev))]')} style={{ boxShadow: 'var(--shadow)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-[var(--accent)]">Bom dia</p>
                <p className="truncate text-[13px] font-semibold">Meu dia</p>
                <p className="truncate text-[9px] text-[var(--text-muted)]">Quarta, 10 de junho · 2 de 5 tarefas</p>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-4 border-[var(--accent)] text-[9px] font-bold">40%</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="btn-primary !min-h-7 !px-2.5 !py-1 !text-[10px]"><Plus className="h-3 w-3" /> Nova tarefa</span>
              <span className="btn-secondary !min-h-7 !px-2.5 !py-1 !text-[10px]">Ver agenda</span>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="card space-y-1.5 p-2.5">
              <p className="text-[10px] font-semibold">Tarefas de hoje</p>
              {[
                { t: 'Estudar funções', done: true }, { t: 'Entregar relatório', done: false }, { t: 'Caminhar 20 min', done: false },
              ].map((task) => (
                <div key={task.t} className="flex items-center gap-1.5 text-[10px]">
                  <span className={cn('flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-md border', task.done ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]')}>
                    {task.done && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span className={cn('truncate', task.done && 'text-[var(--text-muted)] line-through')}>{task.t}</span>
                  <span className="ml-auto shrink-0 rounded-full bg-[var(--accent-muted)] px-1.5 text-[8.5px] font-medium text-[var(--accent)]">alta</span>
                </div>
              ))}
            </div>

            <div className="card space-y-1.5 p-2.5">
              <p className="text-[10px] font-semibold">Agenda</p>
              {[
                { time: '08:00', t: 'Aula — Matemática', color: 'var(--ev-class)' },
                { time: '14:30', t: 'Prova de História', color: 'var(--ev-exam)' },
                { time: '18:00', t: 'Treino', color: 'var(--ev-workout)' },
              ].map((ev) => (
                <div key={ev.time} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-8 shrink-0 font-semibold tabular text-[var(--text-muted)]">{ev.time}</span>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ev.color }} />
                  <span className="truncate">{ev.t}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="card space-y-1.5 p-2.5">
              <p className="text-[10px] font-semibold">Hábitos</p>
              <div className="flex flex-wrap gap-1">
                {['Água', 'Ler', 'Alongar', 'Sono'].map((h, i) => (
                  <span key={h} className={cn('rounded-full border px-1.5 py-0.5 text-[9px]', i < 2 ? 'border-[var(--accent)] bg-[var(--accent-muted)] font-medium text-[var(--accent)]' : 'border-[var(--border)] text-[var(--text-muted)]')}>{h}</span>
                ))}
              </div>
              <div className="flex items-end gap-1 pt-1">
                {[35, 60, 45, 80, 55, 70, 90].map((v, i) => (
                  <span key={i} className="flex-1 rounded-t-sm bg-[var(--accent)]" style={{ height: `${v * 0.34}px`, opacity: 0.45 + i * 0.07 }} />
                ))}
              </div>
            </div>
            <div className="card space-y-1.5 p-2.5">
              <p className="text-[10px] font-semibold">Próximo compromisso</p>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2 text-[10px]">
                <p className="font-semibold">Agora · Aula de Física</p>
                <p className="text-[9px] text-[var(--text-muted)]">até 09:40 · sala 12</p>
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <span className="badge badge-ok !text-[8.5px]">Em dia</span>
                <span className="badge badge-warn !text-[8.5px]">Pedindo atenção</span>
                <span className="rounded-md bg-[var(--info)] px-1.5 py-0.5 text-[8.5px] font-medium text-white">info</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
