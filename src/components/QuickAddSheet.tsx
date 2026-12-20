import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookHeart, BriefcaseBusiness, Check, ChevronRight, Inbox, Loader2, Plus, Sparkles, X, CalendarDays, HeartPulse,
} from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useEventStore } from '@/stores/eventStore';
import { useNoteStore } from '@/stores/noteStore';
import { useInboxStore } from '@/stores/inboxStore';
import { useHabitStore } from '@/stores/habitStore';
import {
  CAPTURE_KIND_LABEL, classifyCapture, describeCapture, type CaptureDraft, type CaptureKind,
} from '@/services/capture';
import { cn, todayISO } from '@/utils/date';
import { useSettingsStore } from '@/stores/settingsStore';
import { uiFeedback } from '@/services/sound';

/**
 * Captura universal (folha inferior).
 *
 * A ação mais usada fica na zona do polegar e volta sozinha depois de salvar.
 * A frase é classificada localmente: o destino aparece na prévia antes de
 * gravar e pode ser trocado nos chips. Quando falta um dado obrigatório (valor
 * de um gasto, por exemplo), o app pergunta em vez de inventar.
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

const KINDS: CaptureKind[] = ['task', 'event', 'note', 'finance', 'leisure', 'habit', 'inbox'];

export function QuickAddSheet({ open, onClose }: Props) {
  const navigate = useNavigate();
  const createTask = useTaskStore((s) => s.create);
  const [title, setTitle] = useState('');
  const [manualKind, setManualKind] = useState<CaptureKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const draft = useMemo(() => (title.trim() ? classifyCapture(title) : null), [title]);

  const effective: CaptureDraft | null = useMemo(() => {
    if (!draft) return null;
    if (!manualKind || manualKind === draft.kind) return draft;
    const next: CaptureDraft = { ...draft, kind: manualKind, question: null, missing: [] };
    if (manualKind === 'finance' && !draft.finance) {
      next.finance = { type: 'expense', amount: null, category: 'outros', description: draft.title };
      next.question = 'Informe o valor no campo abaixo? Sem ele não dá para lançar em Finanças.';
    }
    if (manualKind === 'leisure' && !draft.leisureKind) next.leisureKind = 'atividade';
    if (manualKind === 'habit' && !draft.habit) next.habit = { frequency: 'daily', targetPerWeek: 7 };
    if (manualKind === 'event') next.eventType = draft.eventType ?? 'appointment';
    return next;
  }, [draft, manualKind]);

  const hint = effective ? describeCapture(effective) : '';

  useEffect(() => {
    if (!open) return;
    setDone(null);
    setError(null);
    setManualKind(null);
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

  const refreshTarget = async (kind: CaptureKind): Promise<void> => {
    if (kind === 'task') await useTaskStore.getState().load();
    if (kind === 'event') await useEventStore.getState().loadRange(todayISO(), todayISO());
    if (kind === 'note') await useNoteStore.getState().load();
    if (kind === 'inbox') await useInboxStore.getState().load();
    if (kind === 'habit') await useHabitStore.getState().load();
  };

  const submit = async () => {
    if (!effective) return;
    setSaving(true);
    setError(null);
    try {
      const { saveCapture } = await import('@/services/captureSave');
      const result = await saveCapture(effective);
      await refreshTarget(result.kind);
      setDone(result.message);
      uiFeedback('capture', useSettingsStore.getState().values);
      setTitle('');
      setManualKind(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  const quickTask = async () => {
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await createTask({ title: title.trim(), dueDate: todayISO(), priority: 'medium' });
      setDone('Tarefa criada.');
      uiFeedback('capture', useSettingsStore.getState().values);
      setTitle('');
      setManualKind(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a tarefa.');
    } finally {
      setSaving(false);
    }
  };

  const go = (to: string) => { onClose(); navigate(to); };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 px-0 backdrop-blur-sm sm:items-center sm:px-4" role="dialog" aria-modal="true" aria-label="Captura rápida">
      <button className="absolute inset-0 cursor-default" aria-label="Fechar captura" onClick={onClose} tabIndex={-1} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-t-[20px] border border-[var(--border)] bg-[var(--bg-elev)] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.5)] sm:rounded-[18px]">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Captura universal</p>
            <p className="truncate text-[13px] text-[var(--text-muted)]">Escreva como falaria, o app identifica o destino.</p>
          </div>
          <button className="icon-btn !h-8 !w-8" onClick={onClose} aria-label="Fechar"><X className="h-4 w-4" aria-hidden="true" /></button>
        </div>

        <div className="max-h-[74vh] space-y-3 overflow-y-auto p-4">
          <input
            ref={inputRef}
            className="input !text-[15px]"
            placeholder="Ex.: prova de matemática na próxima semana, gastei 20 no lanche…"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setDone(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); } }}
            aria-label="O que você quer capturar"
            maxLength={400}
          />

          {effective && (
            <div className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
              <div className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Prévia</p>
                  <p className="mt-0.5 text-[13px] font-medium leading-5">
                    {CAPTURE_KIND_LABEL[effective.kind]} · {effective.title}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">
                    {hint || 'Sem data definida, o destino decide o resto.'}
                  </p>
                  {effective.question && <p className="mt-1 text-[11.5px] leading-4 text-[var(--warn)]">{effective.question}</p>}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Salvar como">
                {KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={cn('chip !min-h-7 !px-2 !text-[11px]', effective.kind === kind && 'chip-active')}
                    aria-pressed={effective.kind === kind}
                    onClick={() => setManualKind(kind)}
                  >
                    {CAPTURE_KIND_LABEL[kind]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="text-[12.5px] text-[var(--danger)]" role="alert">{error}</p>}
          {done && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-[var(--ok)]" role="status">
              <Check className="h-4 w-4" aria-hidden="true" /> {done}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-primary flex-1" onClick={() => void submit()} disabled={saving || !effective}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
              {effective ? `Salvar em ${CAPTURE_KIND_LABEL[effective.kind]}` : 'Salvar'}
            </button>
            {effective && effective.kind !== 'task' && (
              <button className="btn-secondary" onClick={() => void quickTask()} disabled={saving} title="Criar como tarefa simples para hoje">
                Como tarefa
              </button>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-2">
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Ou ir direto para</p>
            <div className="flex flex-wrap gap-1.5">
              {shortcuts.map((item) => (
                <button key={item.to} type="button" className="chip !min-h-8 !px-2.5 !text-[11.5px]" onClick={() => go(item.to)} title={item.hint}>
                  <item.icon className="h-3.5 w-3.5" aria-hidden="true" /> {item.label}
                  <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          <p className="text-center text-[10.5px] leading-4 text-[var(--text-soft)]">
            Sempre local. Dá para desfazer em Tarefas, Agenda e na Caixa de entrada.
          </p>
        </div>
      </div>
    </div>
  );
}
