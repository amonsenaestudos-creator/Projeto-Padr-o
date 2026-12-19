import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTaskStore } from '@/stores/taskStore';
import type { TaskWithSubtasks } from '@/types';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { categoryLabel, priorityBadgeClass, priorityLabel, statusBadgeClass, statusLabel } from '@/utils/labels';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { formatRepeat, parseRepeatDays, REPEAT_RULE_LABEL, WEEKDAY_SHORT } from '@/services/recurrence';

const schema = z.object({
  title: z.string().min(1, 'Informe um título.').max(120, 'Título muito longo.'),
  description: z.string().max(1000).optional().default(''),
  dueDate: z.string().optional().default(''),
  dueTime: z.string().optional().default(''),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  category: z.enum(['school', 'study', 'home', 'personal', 'workout', 'other']),
  status: z.enum(['pending', 'in_progress', 'completed', 'postponed', 'cancelled']),
  estimatedMinutes: z.string().optional().default(''),
  preferredTime: z.string().optional().default(''),
  flexibility: z.enum(['flexible', 'fixed']).optional().default('flexible'),
  repeatRule: z.enum(['none', 'daily', 'weekly', 'monthly', 'weekdays', 'custom']).optional().default('none'),
  repeatDays: z.array(z.number()).optional().default([]),
});

type FormValues = z.infer<typeof schema>;

const defaultValues: FormValues = {
  title: '',
  description: '',
  dueDate: '',
  dueTime: '',
  priority: 'medium',
  category: 'personal',
  status: 'pending',
  estimatedMinutes: '',
  preferredTime: '',
  flexibility: 'flexible',
  repeatRule: 'none',
  repeatDays: [],
};

export function TaskForm({
  initial,
  onCancel,
  onSubmit,
  submitLabel,
}: {
  initial?: TaskWithSubtasks | null;
  onCancel?: () => void;
  onSubmit: (values: FormValues) => Promise<void>;
  submitLabel: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial
      ? {
          title: initial.title,
          description: initial.description,
          dueDate: initial.dueDate ?? '',
          dueTime: initial.dueTime ?? '',
          priority: initial.priority,
          category: initial.category,
          status: initial.status,
          estimatedMinutes: initial.estimatedMinutes ? String(initial.estimatedMinutes) : '',
          preferredTime: initial.preferredTime ?? '',
          flexibility: initial.flexibility ?? 'flexible',
          repeatRule: initial.repeatRule ?? 'none',
          repeatDays: parseRepeatDays(initial.repeatDays),
        }
      : defaultValues,
  });
  const repeatRule = watch('repeatRule') ?? 'none';
  const repeatDays = watch('repeatDays') ?? [];
  const toggleRepeatDay = (day: number) => {
    const next = repeatDays.includes(day) ? repeatDays.filter((d) => d !== day) : [...repeatDays, day].sort((a, b) => a - b);
    setValue('repeatDays', next, { shouldDirty: true });
  };

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => {
        setSubmitting(true);
        try {
          await onSubmit(values);
          if (!initial) reset(defaultValues);
        } finally {
          setSubmitting(false);
        }
      })}
    >
      <div>
        <label className="label" htmlFor="title">Título *</label>
        <input id="title" className="input" placeholder="Ex.: Estudar matemática" {...register('title')} />
        {errors.title && <p className="mt-1 text-xs text-[var(--danger)]">{errors.title.message}</p>}
      </div>

      <div>
        <label className="label" htmlFor="description">Descrição</label>
        <textarea id="description" className="input min-h-[96px] resize-y py-3" placeholder="Detalhes opcionais..." {...register('description')} />
        {errors.description && <p className="mt-1 text-xs text-[var(--danger)]">{errors.description.message}</p>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="dueDate">Data</label>
          <input id="dueDate" type="date" className="input" {...register('dueDate')} />
        </div>
        <div>
          <label className="label" htmlFor="dueTime">Horário</label>
          <input id="dueTime" type="time" className="input" {...register('dueTime')} />
        </div>
        <div>
          <label className="label" htmlFor="estimatedMinutes">Duração estimada (min)</label>
          <input id="estimatedMinutes" type="number" min={5} max={1440} step={5} inputMode="numeric" className="input" placeholder="Ex.: 30" {...register('estimatedMinutes')} />
        </div>
      </div>
      <p className="-mt-2 text-xs leading-5 text-[var(--text-muted)]">A duração estimada ajuda o plano do dia a reservar um bloco realista para esta tarefa.</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="preferredTime">Horário preferido (opcional)</label>
          <input id="preferredTime" type="time" className="input" {...register('preferredTime')} />
        </div>
        <div>
          <label className="label" htmlFor="flexibility">Flexibilidade do horário</label>
          <select id="flexibility" className="input" {...register('flexibility')}>
            <option value="flexible">Flexível — o plano escolhe um horário livre</option>
            <option value="fixed">Fixo — só no horário preferido</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="priority">Prioridade</label>
          <select id="priority" className="input" {...register('priority')}>
            <option value="low">Baixa</option>
            <option value="medium">Média</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="category">Categoria</label>
          <select id="category" className="input" {...register('category')}>
            <option value="school">Escola</option>
            <option value="study">Estudos</option>
            <option value="home">Casa</option>
            <option value="personal">Pessoal</option>
            <option value="workout">Treino</option>
            <option value="other">Outros</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">Status</label>
          <select id="status" className="input" {...register('status')}>
            <option value="pending">Pendente</option>
            <option value="in_progress">Em andamento</option>
            <option value="completed">Concluída</option>
            <option value="postponed">Adiada</option>
            <option value="cancelled">Cancelada</option>
          </select>
        </div>
      </div>

      <div className="rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="repeatRule">Repetir tarefa</label>
            <select id="repeatRule" className="input" {...register('repeatRule')}>
              {(Object.keys(REPEAT_RULE_LABEL) as Array<keyof typeof REPEAT_RULE_LABEL>).map((rule) => (
                <option key={rule} value={rule}>{REPEAT_RULE_LABEL[rule]}</option>
              ))}
            </select>
          </div>
          {(repeatRule === 'weekly' || repeatRule === 'custom') && (
            <div>
              <p className="label">Dias da semana</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana da recorrência">
                {WEEKDAY_SHORT.map((label, day) => {
                  const active = repeatDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleRepeatDay(day)}
                      className={cn(
                        'min-h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-muted)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] hover:text-[var(--text)]',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
          Ao concluir, a próxima ocorrência é criada automaticamente. Se o horário passar muito (padrão: 3h), a ocorrência é marcada como feita sozinha para não acumular atrasos — ajuste em Configurações. Tarefas comuns não são alteradas.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? 'Salvando...' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

export function TaskItem({
  task,
  compact,
  onEdit,
}: {
  task: TaskWithSubtasks;
  compact?: boolean;
  onEdit?: (task: TaskWithSubtasks) => void;
}) {
  const toggle = useTaskStore((s) => s.toggle);
  const remove = useTaskStore((s) => s.remove);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const overdue = isTaskOverdue(task);
  const pending = isTaskPending(task);

  const meta = useMemo(() => {
    const parts: string[] = [];
    if (task.dueDate) {
      parts.push(task.dueDate === todayISO() ? 'Hoje' : formatDateBR(task.dueDate));
    }
    if (task.dueTime) parts.push(task.dueTime.slice(0, 5));
    if (task.estimatedMinutes) parts.push(`~${task.estimatedMinutes} min`);
    parts.push(categoryLabel(task.category));
    if (task.repeatRule !== 'none') parts.push(`Repete: ${formatRepeat(task)}`);
    return parts.join(' • ');
  }, [task]);

  return (
    <div className={cn('card-flat p-4 transition-all duration-200', task.status === 'completed' && 'opacity-75')}>
      <div className="flex items-start gap-3">
        <button
          className={cn(
            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-150',
            task.status === 'completed'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
              : 'border-[var(--border-strong)] bg-transparent hover:border-[var(--accent)] hover:bg-[var(--accent-muted)]'
          )}
          aria-label={task.status === 'completed' ? 'Marcar como pendente' : 'Marcar como concluída'}
          onClick={async () => {
            setBusy(true);
            try { await toggle(task.id); } finally { setBusy(false); }
          }}
          disabled={busy}
        >
          {task.status === 'completed' && (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="m5 12 4 4 10-10" />
            </svg>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className={cn('text-[15px] font-medium leading-5 text-[var(--text)]', task.status === 'completed' && 'line-through text-[var(--text-muted)]')}>
                {task.title}
              </p>
              {!compact && task.description && (
                <p className="mt-1 line-clamp-2 text-sm leading-6 text-[var(--text-muted)]">{task.description}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
                <span>{meta || 'Sem data definida'}</span>
                {task.subtasks.length > 0 && (
                  <span className="text-[var(--text-soft)]">· {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length} subtarefas</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {overdue && pending && <span className="badge badge-danger">Atrasada</span>}
              <span className={cn('badge', priorityBadgeClass(task.priority))}>{priorityLabel(task.priority)}</span>
              {!compact && <span className={cn('badge', statusBadgeClass(task.status))}>{statusLabel(task.status)}</span>}
            </div>
          </div>

          {!compact && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {onEdit && (
                <button className="btn-ghost px-2 py-1.5 text-xs" onClick={() => onEdit(task)}>
                  Editar
                </button>
              )}
              {!confirmDelete ? (
                <button
                  className="btn-ghost px-2 py-1.5 text-xs text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_9%,transparent)] hover:text-[var(--danger)]"
                  onClick={() => setConfirmDelete(true)}
                  disabled={busy}
                >
                  Excluir
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)] px-2 py-1">
                  <span className="text-xs text-[var(--danger)]">Excluir tarefa?</span>
                  <button
                    className="text-xs font-medium text-[var(--danger)] hover:underline"
                    onClick={async () => {
                      setBusy(true);
                      try { await remove(task.id); } finally { setBusy(false); setConfirmDelete(false); }
                    }}
                  >
                    Confirmar
                  </button>
                  <button className="text-xs text-[var(--text-muted)] hover:underline" onClick={() => setConfirmDelete(false)}>Cancelar</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
