import { useMemo, useState } from 'react';
import { Check, ListChecks, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui';
import { useTaskStore } from '@/stores/taskStore';
import { createTask } from '@/services/tasks';
import { parseTaskText } from '@/services/assistant';
import type { Task } from '@/types';
import { cn, todayISO } from '@/utils/date';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface Draft {
  title: string;
  dueDate: string;
  dueTime: string | null;
  category: Task['category'];
}

const MAX_ITEMS = 12;

/**
 * Ritual de dois minutos.
 *
 * Três perguntas curtas em vez de um formulário: despejar o que está solto,
 * escolher uma coisa que precisa sair hoje e confirmar. As frases aceitam data
 * e hora escritas do jeito normal ("pagar boleto amanhã às 9h").
 */
export function OrganizeRitual({ open, onClose }: Props) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [raw, setRaw] = useState('');
  const [choice, setChoice] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = todayISO();

  const drafts = useMemo<Draft[]>(() => {
    const seen = new Set<string>();
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, MAX_ITEMS)
      .map((line) => {
        const parsed = parseTaskText(line, today);
        return {
          title: parsed.title.trim() || line,
          dueDate: parsed.dueDate ?? today,
          dueTime: parsed.dueTime,
          category: parsed.category,
        };
      })
      .filter((draft) => {
        const key = draft.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [raw, today]);

  const reset = () => {
    setStep(0);
    setRaw('');
    setChoice(0);
    setSaving(false);
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const confirm = async () => {
    if (drafts.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      for (const [index, draft] of drafts.entries()) {
        const chosen = index === choice;
        await createTask({
          title: draft.title,
          dueDate: draft.dueDate,
          dueTime: draft.dueTime,
          category: draft.category,
          priority: chosen ? 'high' : 'medium',
          status: 'pending',
        });
      }
      await useTaskStore.getState().load();
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar as tarefas.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : close}
      title="Organizar em 2 minutos"
      description="Sem configurar nada. Escreva o que está solto e escolha uma coisa para o dia."
      dismissible={!saving}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className={cn('h-1.5 flex-1 rounded-full', index <= step ? 'bg-[var(--accent)]' : 'bg-[var(--bg-muted)]')}
            />
          ))}
        </div>

        {step === 0 && (
          <div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">O que está solto na sua cabeça?</span>
              <textarea
                className="input min-h-[120px] resize-y text-sm"
                value={raw}
                onChange={(event) => setRaw(event.target.value)}
                placeholder={'pagar boleto amanhã às 9h\nresumo de biologia para sexta\ncomprar presente da mãe'}
                aria-describedby="ritual-hint"
                maxLength={1200}
              />
            </label>
            <p id="ritual-hint" className="mt-1.5 text-[11.5px] leading-4 text-[var(--text-muted)]">
              Uma linha por tarefa. Data e hora escritas na frase são lidas automaticamente. Sem data, entra para hoje.
            </p>
            {drafts.length > 0 && (
              <p className="mt-1 text-[11.5px] font-medium text-[var(--accent)]">
                {drafts.length} {drafts.length === 1 ? 'tarefa pronta' : 'tarefas prontas'} para criar
              </p>
            )}
          </div>
        )}

        {step === 1 && (
          <div>
            <p className="text-sm font-medium">Qual é a única coisa que precisa sair hoje?</p>
            <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
              Ela entra com prioridade alta e aparece primeiro no Meu dia. As outras não somem.
            </p>
            <div className="mt-2.5 space-y-1.5" role="radiogroup" aria-label="Prioridade do dia">
              {drafts.map((draft, index) => (
                <button
                  key={`${draft.title}-${index}`}
                  type="button"
                  role="radio"
                  aria-checked={choice === index}
                  onClick={() => setChoice(index)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-[12px] border px-3 py-2.5 text-left text-[13px] transition-colors',
                    choice === index
                      ? 'border-[var(--accent)] bg-[var(--accent-muted)]'
                      : 'border-[var(--border)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      choice === index ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]',
                    )}
                    aria-hidden="true"
                  >
                    {choice === index && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{draft.title}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {draft.dueDate === today ? 'hoje' : draft.dueDate}
                      {draft.dueTime ? ` às ${draft.dueTime}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <p className="text-sm font-medium">Ficou assim:</p>
            <ul className="mt-2 space-y-1.5 text-[12.5px]">
              {drafts.map((draft, index) => (
                <li key={`${draft.title}-${index}`} className="flex items-start gap-2">
                  <Sparkles
                    className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', index === choice ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]')}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block', index === choice && 'font-semibold')}>{draft.title}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      {draft.dueDate === today ? 'hoje' : draft.dueDate}
                      {draft.dueTime ? ` às ${draft.dueTime}` : ''}
                      {index === choice ? ' · prioridade alta' : ''}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11.5px] leading-4 text-[var(--text-muted)]">
              Nada é criado até você confirmar. Depois dá para editar ou excluir cada tarefa normalmente.
            </p>
          </div>
        )}

        {error && <p className="text-xs text-[var(--danger)]" role="alert">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <button
            type="button"
            className="btn-ghost !min-h-9 !px-3 text-xs"
            onClick={() => (step === 0 ? close() : setStep((value) => (value - 1) as 0 | 1 | 2))}
            disabled={saving}
          >
            {step === 0 ? 'Agora não' : 'Voltar'}
          </button>
          {step < 2 ? (
            <button
              type="button"
              className="btn-primary !min-h-9 !px-3 text-xs"
              onClick={() => setStep((value) => (value + 1) as 0 | 1 | 2)}
              disabled={drafts.length === 0}
            >
              {step === 0 ? 'Escolher uma coisa' : 'Ver resumo'}
            </button>
          ) : (
            <button type="button" className="btn-primary !min-h-9 !px-3 text-xs" onClick={() => void confirm()} disabled={saving}>
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Criando…' : `Criar ${drafts.length} ${drafts.length === 1 ? 'tarefa' : 'tarefas'}`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
