import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '@/components/ui';
import { listAllLinks, listLibrary } from '@/services/library';
import { listNotes } from '@/services/notes';
import { listTasks } from '@/services/tasks';
import { listEvents } from '@/services/events';
import {
  completeTerminalCommand, executeTerminalCommand, hasFound1400, markFound1400, terminalWelcome,
  type TerminalContext, type TerminalData,
} from '@/services/retroTerminal';
import { addDaysISO } from '@/services/smartPlanner';
import { todayISO } from '@/utils/date';
import { parseIdentity } from '@/services/identity';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppStore } from '@/stores/appStore';

interface Line { id: number; kind: 'in' | 'out' | 'sys'; text: string }
interface HistoryEntry { command: string; lines: Line[] }

async function loadTerminalData(): Promise<TerminalData> {
  const today = todayISO();
  const [tasks, notes, events, library, links] = await Promise.all([
    listTasks(),
    listNotes(),
    listEvents(today, addDaysISO(today, 60)),
    listLibrary(),
    listAllLinks(),
  ]);
  const identity = parseIdentity(useSettingsStore.getState().values);
  return {
    today,
    now: new Date(),
    userName: identity.name || undefined,
    tasks: tasks.map((task) => ({ title: task.title, status: task.status, dueDate: task.dueDate, priority: task.priority })),
    notes: notes.map((note) => ({ title: note.title, content: note.content, tags: note.tags })),
    events: events.map((event) => ({ title: event.title, startDate: event.startDate, startTime: event.startTime })),
    library: library.map((item) => ({ title: item.title, kind: item.kind })),
    linksCount: links.length,
  };
}

/**
 * Terminal retrô (easter egg): abre pelo código Konami, pela paleta de comandos
 * ou pela página de Créditos. Lê os dados reais do aparelho e nunca altera
 * tarefas, notas, agenda ou finanças.
 */
export function RetroTerminal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState('');
  const [data, setData] = useState<TerminalData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const idRef = useRef(1);
  const outputRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const nextId = useCallback(() => { const id = idRef.current; idRef.current += 1; return id; }, []);
  const boot = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLines([]);
    setHistory([]);
    setHistoryIndex(null);
    setInput('');
    try {
      const loaded = await loadTerminalData();
      setData(loaded);
      setLines(terminalWelcome(loaded).map((text) => ({ id: nextId(), kind: 'sys' as const, text })));
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Não foi possível ler os dados locais.');
    } finally {
      setLoading(false);
    }
  }, [nextId]);

  useEffect(() => {
    if (open) void boot();
  }, [open, boot]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open, loading]);

  useEffect(() => {
    const node = outputRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [lines]);

  if (!open) return null;

  const run = (raw: string) => {
    const command = raw.trim();
    if (!command) return;
    if (!data) {
      setLines((prev) => [...prev, { id: nextId(), kind: 'sys', text: 'Ainda sem dados locais para consultar. Feche e abra o terminal novamente.' }]);
      setInput('');
      return;
    }
    const ctx: TerminalContext = {
      data,
      navigate: (path) => navigate(path),
      toggleTheme: () => {
        useAppStore.getState().toggleTheme();
        void useSettingsStore.getState().setSetting('theme', useAppStore.getState().theme);
      },
      toggleFocus: () => window.dispatchEvent(new CustomEvent('focus:toggle')),
      discover1400: markFound1400,
      alreadyFound1400: hasFound1400(),
    };
    const result = executeTerminalCommand(command, ctx);
    if (result.clear) {
      setLines([]);
      setHistory((prev) => [...prev, { command, lines: [] }].slice(-40));
      setHistoryIndex(null);
      setInput('');
      return;
    }
    const output: Line[] = result.lines.map((text) => ({ id: nextId(), kind: 'out', text }));
    setLines((prev) => [...prev, { id: nextId(), kind: 'in', text: command }, ...output]);
    setHistory((prev) => [...prev, { command, lines: output }].slice(-40));
    setHistoryIndex(null);
    setInput('');
    if (result.close) window.setTimeout(onClose, 220);
  };

  const navigateHistory = (direction: 'up' | 'down') => {
    if (history.length === 0) return;
    if (direction === 'up') {
      const next = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(next);
      setInput(history[next]?.command ?? '');
    } else if (historyIndex !== null) {
      const next = historyIndex + 1;
      if (next >= history.length) { setHistoryIndex(null); setInput(''); }
      else { setHistoryIndex(next); setInput(history[next]?.command ?? ''); }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Terminal retrô"
      description="Um cantinho antigo do ORBE. Ele só lê os dados deste aparelho; nada é alterado nem enviado."
      wide
    >
      <div className="orbe-terminal overflow-hidden rounded-[14px] border border-[#1f3b34] bg-[#07120f] text-[13px] leading-6 text-[#9ff0cf] shadow-inner">
        <div className="flex items-center justify-between gap-2 border-b border-[#163029] px-3.5 py-2 text-[11px] text-[#5fa88d]">
          <span>orbe@local — sessão somente leitura</span>
          <button type="button" className="text-[#9ff0cf] underline decoration-dotted underline-offset-2 hover:text-white" onClick={() => void boot()}>
            reiniciar
          </button>
        </div>
        <div ref={outputRef} className="orbe-terminal-output h-[min(46vh,340px)] overflow-y-auto px-3.5 py-3" role="log" aria-live="polite" aria-label="Saída do terminal">
          {loading && <p className="text-[#5fa88d]">Carregando dados locais…</p>}
          {error && <p className="text-[#ffb4a8]">Falha ao ler os dados: {error}. Nada foi alterado.</p>}
          {lines.map((line) => (
            <p key={line.id} className={line.kind === 'in' ? 'mt-2 text-[#e9fff6]' : line.kind === 'sys' ? 'text-[#c7ffe9]' : 'text-[#9ff0cf]'}>
              {line.kind === 'in' ? <span className="text-[#63d6a8]">orbe&gt; </span> : null}
              {line.text}
            </p>
          ))}
        </div>
        <form
          className="flex items-center gap-2 border-t border-[#163029] px-3.5 py-2.5"
          onSubmit={(event) => { event.preventDefault(); run(input); }}
        >
          <label htmlFor="retro-terminal-input" className="shrink-0 text-[#63d6a8]">orbe&gt;</label>
          <input
            ref={inputRef}
            id="retro-terminal-input"
            className="min-w-0 flex-1 bg-transparent text-[#e9fff6] outline-none placeholder:text-[#3f7a66]"
            placeholder='digite "ajuda"…'
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp') { event.preventDefault(); navigateHistory('up'); }
              else if (event.key === 'ArrowDown') { event.preventDefault(); navigateHistory('down'); }
              else if (event.key === 'Tab') {
                const completed = completeTerminalCommand(input);
                if (completed) { event.preventDefault(); setInput(`${completed} `); }
              }
            }}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            disabled={loading}
          />
          <button type="submit" className="rounded-lg border border-[#2c5a4b] px-2.5 py-1 text-[11.5px] text-[#c7ffe9] transition-colors hover:bg-[#123128] disabled:opacity-50" disabled={loading}>
            Executar
          </button>
        </form>
      </div>
      <p className="mt-2.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
        Dica: <kbd className="rounded border border-[var(--border)] px-1 text-[10px]">↑</kbd>/<kbd className="rounded border border-[var(--border)] px-1 text-[10px]">↓</kbd> navegam no histórico e{' '}
        <kbd className="rounded border border-[var(--border)] px-1 text-[10px]">Tab</kbd> completa o comando. Comandos não salvam, não concluem e não apagam nada.
      </p>
    </Modal>
  );
}
