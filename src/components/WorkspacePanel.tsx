import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, HeartPulse, Inbox, ListChecks, Loader2, PanelRightClose, Plus, Search, Sparkles, TriangleAlert } from 'lucide-react';
import { MENU_ITEMS } from '@/config/navItems';
import { useRecentPages } from '@/hooks/useRecentPages';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useHabitStore } from '@/stores/habitStore';
import { addInbox } from '@/services/inbox';
import { addDaysISO } from '@/services/smartPlanner';
import { summarizeDayPulse } from '@/services/workspace';
import { cn, todayISO } from '@/utils/date';

/**
 * Painel de trabalho (Workspace desktop, a partir de 1280 px).
 *
 * Terceiro painel do shell, ao lado da navegacao e do conteudo:
 * - captura rapida que grava de verdade na Caixa de entrada (`inbox_items`);
 * - pulso do dia com dados reais de tarefas, agenda e habitos;
 * - atalhos para acoes que ja existem (assistente, busca, captura) e recentes.
 *
 * Abaixo de `xl` o proprio CSS esconde o painel (o app segue em coluna unica).
 * O componente e carregado sob demanda e so e montado quando o painel esta aberto.
 */

export function WorkspacePanel({ onClose }: { onClose: () => void }) {
  const location = useLocation();
  const { recent } = useRecentPages(location.pathname);
  const tasks = useTaskStore((s) => s.tasks);
  const events = useEventStore((s) => s.events);
  const habits = useHabitStore((s) => s.habits);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const today = todayISO();

  useEffect(() => {
    let mounted = true;
    (async () => {
      await Promise.allSettled([
        useTaskStore.getState().load(),
        useEventStore.getState().loadRange(addDaysISO(today, -1), addDaysISO(today, 14)),
        useHabitStore.getState().load(),
      ]);
      if (mounted) setLoading(false);
    })();
    return () => { mounted = false; };
  }, [today]);

  const pulse = useMemo(
    () => summarizeDayPulse({ tasks, events, habits, today }),
    [tasks, events, habits, today],
  );

  const recentItems = recent
    .filter((to) => to !== location.pathname)
    .map((to) => MENU_ITEMS.find((item) => item.to === to))
    .filter((item): item is (typeof MENU_ITEMS)[number] => Boolean(item));

  const dateLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date());

  const submitCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) { setError('Escreva algo para guardar na caixa de entrada.'); setNotice(false); return; }
    setSaving(true);
    setError(null);
    setNotice(false);
    try {
      await addInbox(clean, 'idea');
      setText('');
      setNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível guardar agora.');
    } finally {
      setSaving(false);
    }
  };

  const fire = (event: string) => window.dispatchEvent(new CustomEvent(event));

  return (
    <aside
      aria-label="Painel de trabalho"
      className="app-workspace-panel sticky top-0 hidden h-screen w-[340px] shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-elev)] xl:flex"
    >
      <div className="flex h-[72px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-4">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Painel de trabalho</p>
          <p className="mt-0.5 truncate text-sm font-semibold first-letter:uppercase">{dateLabel}</p>
        </div>
        <button
          type="button"
          className="icon-btn !h-9 !w-9 !rounded-[10px]"
          onClick={onClose}
          aria-label="Fechar painel de trabalho"
          title="Fechar painel (P)"
        >
          <PanelRightClose className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto p-4">
        {/* Captura rápida real: grava em inbox_items */}
        <section aria-labelledby="ws-capture-title">
          <h2 id="ws-capture-title" className="section-title">Captura rápida</h2>
          <form className="mt-2" onSubmit={submitCapture}>
            <label className="sr-only" htmlFor="ws-capture">Texto para guardar na caixa de entrada</label>
            <textarea
              id="ws-capture"
              className="input min-h-[76px] resize-y py-2.5 text-sm"
              placeholder="Ideia, lembrete, tarefa... vai para a Caixa de entrada."
              maxLength={1000}
              value={text}
              onChange={(e) => { setText(e.target.value); setError(null); setNotice(false); }}
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--text-soft)]">{text.trim().length}/1000</span>
              <button type="submit" className="btn-primary !min-h-9 px-3 text-xs" disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Inbox className="h-3.5 w-3.5" aria-hidden="true" />}
                {saving ? 'Guardando...' : 'Guardar na caixa'}
              </button>
            </div>
          </form>
          {error && <p role="alert" className="mt-2 text-xs text-[var(--danger)]">{error}</p>}
          {notice && (
            <p role="status" className="mt-2 text-xs text-[var(--ok)]">
              Guardado na caixa de entrada. <Link to="/caixa" className="font-medium underline">Abrir caixa de entrada</Link>
            </p>
          )}
          <p className="mt-1.5 text-[11px] leading-4 text-[var(--text-soft)]">Não vira tarefa sozinho: você organiza depois na Caixa de entrada.</p>
        </section>

        {/* Pulso do dia: números reais do banco local */}
        <section aria-labelledby="ws-pulse-title">
          <div className="flex items-center justify-between gap-2">
            <h2 id="ws-pulse-title" className="section-title">Pulso do dia</h2>
            {loading && <span role="status" className="text-[11px] text-[var(--text-soft)]">Carregando...</span>}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <PulseTile to="/tarefas" label="Tarefas hoje" value={String(pulse.todayTasks)} icon={ListChecks} loading={loading} />
            <PulseTile to="/tarefas" label="Atrasadas" value={String(pulse.overdue)} icon={TriangleAlert} loading={loading} tone={pulse.overdue > 0 ? 'danger' : 'neutral'} />
            <PulseTile to="/agenda" label="Compromissos hoje" value={String(pulse.eventsToday)} icon={CalendarDays} loading={loading} />
            <PulseTile to="/agenda" label="Próximos 7 dias" value={String(pulse.eventsNext)} icon={CalendarDays} loading={loading} />
            <PulseTile
              to="/habitos"
              label="Hábitos hoje"
              value={`${pulse.habitsDone}/${pulse.habitsDue}`}
              icon={HeartPulse}
              loading={loading}
              tone={pulse.habitsDue > 0 && pulse.habitsDone >= pulse.habitsDue ? 'ok' : 'neutral'}
              wide
            />
          </div>
        </section>

        {/* Atalhos para ações que já existem no app */}
        <section aria-labelledby="ws-actions-title">
          <h2 id="ws-actions-title" className="section-title">Ações</h2>
          <div className="mt-2 grid gap-2">
            <button type="button" className="btn-secondary justify-start !min-h-10 px-3 text-xs" onClick={() => fire('assistant:open')}>
              <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> Perguntar ao ORBE
            </button>
            <button type="button" className="btn-secondary justify-start !min-h-10 px-3 text-xs" onClick={() => fire('search:open')}>
              <Search className="h-4 w-4" aria-hidden="true" /> Busca global <kbd className="ml-auto rounded border border-[var(--border)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold">Ctrl K</kbd>
            </button>
            <button type="button" className="btn-secondary justify-start !min-h-10 px-3 text-xs" onClick={() => fire('quick-add:open')}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Captura rápida <kbd className="ml-auto rounded border border-[var(--border)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold">N</kbd>
            </button>
          </div>
        </section>

        {recentItems.length > 0 && (
          <section aria-labelledby="ws-recent-title">
            <h2 id="ws-recent-title" className="section-title">Recentes</h2>
            <nav aria-label="Módulos recentes" className="mt-2 space-y-0.5">
              {recentItems.map((item) => (
                <Link key={item.to} to={item.to} className="nav-item" title={item.description}>
                  <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                  <span className="truncate">{item.title}</span>
                </Link>
              ))}
            </nav>
          </section>
        )}

        <p className="text-[11px] leading-4 text-[var(--text-soft)]">
          O painel aparece só em telas largas (1280 px ou mais) e fica guardado como preferência neste aparelho. No celular o ORBE continua em coluna única.
        </p>
      </div>
    </aside>
  );
}

function PulseTile({ to, label, value, icon: Icon, loading, tone = 'neutral', wide = false }: {
  to: string;
  label: string;
  value: string;
  icon: typeof ListChecks;
  loading: boolean;
  tone?: 'neutral' | 'ok' | 'danger';
  wide?: boolean;
}) {
  return (
    <Link
      to={to}
      className={cn(
        'group flex min-w-0 flex-col gap-0.5 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]',
        wide && 'col-span-2 flex-row items-center justify-between',
      )}
      title={`Abrir ${label}`}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        <Icon className={cn('h-3.5 w-3.5 shrink-0', tone === 'danger' && 'text-[var(--danger)]', tone === 'ok' && 'text-[var(--ok)]')} aria-hidden="true" />
        {label}
      </span>
      <span className={cn(
        'text-lg font-semibold tabular leading-tight',
        tone === 'danger' && 'text-[var(--danger)]',
        tone === 'ok' && 'text-[var(--ok)]',
      )}>
        {loading ? '…' : value}
      </span>
    </Link>
  );
}
