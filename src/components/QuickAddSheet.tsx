import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookHeart, BriefcaseBusiness, Check, Inbox, ListChecks, Plus, X, CalendarDays, HeartPulse,
} from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { describeParsed, parseTaskText } from '@/services/assistant';
import { todayISO } from '@/utils/date';

/**
 * Folha de captura rápida (bottom sheet).
 *
 * Padrão dos apps de referência: a ação mais usada fica na zona do polegar,
 * abre uma folha curta (não um modal no meio da tela) e volta sozinha depois
 * de salvar. ESC, clique no fundo e o X fecham.
 */

interface Props {
  open: boolean;
  onClose: () => void;
}

const shortcuts = [
  { to: '/agenda', label: 'Evento', hint: 'Compromisso com data e hora', icon: CalendarDays },
  { to: '/habitos', label: 'Hábito', hint: 'Algo para repetir', icon: HeartPulse },
  { to: '/trabalhos', label: 'Trabalho', hint: 'Entrega com prazo', icon: BriefcaseBusiness },
  { to: '/anotacoes', label: 'Nota', hint: 'Ideia ou resumo', icon: BookHeart },
  { to: '/caixa', label: 'Caixa de entrada', hint: 'Capture e triagem depois', icon: Inbox },
];

export function QuickAddSheet({ open, onClose }: Props) {
  const navigate = useNavigate();
  const createTask = useTaskStore((s) => s.create);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const parsed = useMemo(() => parseTaskText(title), [title]);
  const hint = title.trim() ? describeParsed(parsed) : '';

  useEffect(() => {
    if (!open) return;
    setDone(null);
    setError(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const submit = async () => {
    const value = title.trim();
    if (!value) { setError('Escreva o que precisa ser feito.'); return; }
    setSaving(true);
    setError(null);
    try {
      await createTask({
        title: parsed.title,
        dueDate: parsed.dueDate ?? todayISO(),
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        category: parsed.category,
        estimatedMinutes: parsed.estimatedMinutes,
        status: 'pending',
      });
      setTitle('');
      setDone(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  const go = (to: string) => { onClose(); navigate(to); };

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label="Captura rápida">
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">Captura rápida</p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.01em]">O que entrou na sua cabeça?</h2>
          </div>
          <button className="icon-btn !h-9 !w-9" onClick={onClose} aria-label="Fechar captura rápida">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 flex gap-2">
          <input
            ref={inputRef}
            className="input" maxLength={140}
            placeholder="Ex.: estudar física amanhã às 15h"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setDone(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void submit(); } }}
            aria-label="Título da tarefa rápida"
          />
          <button className="btn-primary shrink-0" onClick={() => void submit()} disabled={saving}>
            <Plus className="h-4 w-4" aria-hidden="true" /> {saving ? '…' : 'Tarefa'}
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--text-soft)]" aria-live="polite">
          {hint
            ? <>Entendi: <span className="font-medium text-[var(--text-muted)]">{hint}</span>. Dá para ajustar depois em Tarefas.</>
            : 'Escreva do seu jeito: “amanhã”, “sexta 15h”, “por 30 min”. Sem data, entra para hoje.'}
        </p>

        {done && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--ok)]" role="status">
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> “{done}” criada. Pode fechar ou continuar capturando.
          </p>
        )}
        {error && <p className="mt-2 text-xs text-[var(--danger)]" role="alert">{error}</p>}

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {shortcuts.map((item) => (
            <button key={item.to} className="quick-action" onClick={() => go(item.to)}>
              <span className="quick-action-icon"><item.icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
              <span className="min-w-0 text-left">
                <span className="block text-sm font-medium">{item.label}</span>
                <span className="block text-[11px] text-[var(--text-muted)]">{item.hint}</span>
              </span>
            </button>
          ))}
        </div>

        <button className="btn-secondary mt-3 w-full" onClick={() => go('/tarefas')}>
          <ListChecks className="h-4 w-4" aria-hidden="true" /> Ver todas as tarefas
        </button>
      </div>
    </>
  );
}
