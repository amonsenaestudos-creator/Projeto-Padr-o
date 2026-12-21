import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { isAssignmentDone, isAssignmentOverdue } from '@/services/assignments';
import type { AssignmentWithSteps } from '@/types';
import { Check } from 'lucide-react';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { ConfirmDialog, PageHeader } from '@/components/ui';
import { SkeletonList } from '@/components/ui';
import { LinkedKnowledge } from '@/components/LinkedKnowledge';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';

const statusMeta: Record<string, { label: string; cls: string }> = {
  not_started: { label: 'Não iniciado', cls: 'badge-neutral' },
  in_progress: { label: 'Em andamento', cls: 'badge-info' },
  waiting: { label: 'Aguardando', cls: 'badge-medium' },
  review: { label: 'Em revisão', cls: 'badge-medium' },
  completed: { label: 'Concluído', cls: 'badge-completed' },
  delivered: { label: 'Entregue', cls: 'badge-completed' },
};

const priorityMeta: Record<string, { label: string; cls: string }> = {
  low: { label: 'Baixa', cls: 'badge-low' },
  medium: { label: 'Média', cls: 'badge-neutral' },
  high: { label: 'Alta', cls: 'badge-medium' },
  urgent: { label: 'Urgente', cls: 'badge-danger' },
};

const schema = z.object({
  title: z.string().min(1, 'Informe um título.').max(140),
  dueDate: z.string().optional().default(''),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  status: z.enum(['not_started', 'in_progress', 'waiting', 'review', 'completed', 'delivered']),
  teacherName: z.string().max(120).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
});
type FormValues = z.infer<typeof schema>;

type Filter = 'all' | 'pending' | 'soon' | 'overdue' | 'done';

function daysUntil(date: string, today: string): number {
  const a = new Date(today + 'T00:00:00').getTime();
  const b = new Date(date + 'T00:00:00').getTime();
  return Math.round((b - a) / 86400000);
}

function dueLabel(a: AssignmentWithSteps, today: string): string {
  if (!a.dueDate) return 'Sem prazo';
  const d = daysUntil(a.dueDate, today);
  const base = formatDateBR(a.dueDate);
  if (isAssignmentDone(a)) return base;
  if (d < 0) return `${base} • ${Math.abs(d)} ${Math.abs(d) === 1 ? 'dia' : 'dias'} atrás`;
  if (d === 0) return `${base} • hoje`;
  if (d === 1) return `${base} • amanhã`;
  return `${base} • em ${d} dias`;
}

export function AssignmentsPage() {
  const assignments = useAssignmentStore((s) => s.assignments);
  const loading = useAssignmentStore((s) => s.loading);
  const create = useAssignmentStore((s) => s.create);
  const update = useAssignmentStore((s) => s.update);
  const remove = useAssignmentStore((s) => s.remove);
  const addStep = useAssignmentStore((s) => s.addStep);
  const toggleStep = useAssignmentStore((s) => s.toggleStep);
  const deleteStep = useAssignmentStore((s) => s.deleteStep);

  const [filter, setFilter] = useState<Filter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentWithSteps | null>(null);
  const [newStep, setNewStep] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const today = todayISO();
  useUnsavedChanges(formDirty && (formOpen || !!editing));

  const counts = useMemo(() => ({
    all: assignments.length,
    pending: assignments.filter((a) => !isAssignmentDone(a)).length,
    soon: assignments.filter((a) => !isAssignmentDone(a) && a.dueDate && daysUntil(a.dueDate, today) >= 0 && daysUntil(a.dueDate, today) <= 7).length,
    overdue: assignments.filter((a) => isAssignmentOverdue(a, today)).length,
    done: assignments.filter(isAssignmentDone).length,
  }), [assignments, today]);

  const filtered = useMemo(() => assignments.filter((a) => {
    switch (filter) {
      case 'pending': return !isAssignmentDone(a);
      case 'soon': return !isAssignmentDone(a) && !!a.dueDate && daysUntil(a.dueDate, today) >= 0 && daysUntil(a.dueDate, today) <= 7;
      case 'overdue': return isAssignmentOverdue(a, today);
      case 'done': return isAssignmentDone(a);
      default: return true;
    }
  }), [assignments, filter, today]);

  const closeForm = () => { setFormOpen(false); setEditing(null); setNewStep(''); setFormDirty(false); };
  const requestClose = () => { if (formDirty) setDiscardOpen(true); else closeForm(); };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Acadêmico"
        title="Trabalhos"
        description="Divida entregas grandes em passos pequenos e visíveis."
        actions={(
          <button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }} aria-expanded={formOpen || !!editing}>
            Novo trabalho
          </button>
        )}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Pendentes" value={counts.pending} />
        <Metric label="Próximos 7 dias" value={counts.soon} tone="warn" />
        <Metric label="Atrasados" value={counts.overdue} tone={counts.overdue > 0 ? 'danger' : 'default'} />
        <Metric label="Concluídos" value={counts.done} tone="ok" />
      </div>

      {(formOpen || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Novo trabalho'}</p>
              <h2 className="mt-2 text-lg font-semibold">{editing ? 'Editar trabalho' : 'Criar trabalho'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={requestClose}>Fechar</button>
          </div>

          <AssignmentForm
            key={editing?.id ?? 'novo'}
            initial={editing}
            submitLabel={editing ? 'Salvar alterações' : 'Criar trabalho'}
            onDirtyChange={setFormDirty}
            onCancel={requestClose}
            onSubmit={async (v) => {
              const payload = {
                title: v.title, description: v.description, teacherName: v.teacherName,
                dueDate: v.dueDate || null, priority: v.priority, status: v.status, notes: v.notes,
              };
              if (editing) { await update(editing.id, payload); closeForm(); }
              else { await create(payload); closeForm(); }
            }}
          />

          {editing && (
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Etapas</h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Uma etapa por vez. Marque conforme avança.</p>
                </div>
                <span className="text-xs text-[var(--text-muted)]">
                  {editing.steps.filter((s) => s.completed).length}/{editing.steps.length}
                </span>
              </div>

              {editing.steps.length > 0 && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                  <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${Math.round((editing.steps.filter((s) => s.completed).length / editing.steps.length) * 100)}%` }} />
                </div>
              )}

              <div className="mt-3 space-y-2">
                {editing.steps.length === 0 && (
                  <p className="rounded-[14px] border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">
                    Nenhuma etapa ainda. Ex.: pesquisar, escrever introdução, revisar.
                  </p>
                )}
                {editing.steps.map((step) => (
                  <div key={step.id} className="flex items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2.5">
                    <button
                      className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                        step.completed ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] hover:border-[var(--accent)]')}
                      aria-label={step.completed ? 'Desmarcar etapa' : 'Concluir etapa'}
                      onClick={async () => {
                        await toggleStep(step.id);
                        const updated = useAssignmentStore.getState().assignments.find((a) => a.id === editing.id) ?? null;
                        setEditing(updated);
                      }}
                    >
                      {step.completed && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
                    </button>
                    <span className={cn('flex-1 text-sm', step.completed && 'text-[var(--text-muted)] line-through')}>{step.title}</span>
                    <button className="text-xs text-[var(--danger)] hover:underline"
                      onClick={async () => {
                        await deleteStep(step.id);
                        const updated = useAssignmentStore.getState().assignments.find((a) => a.id === editing.id) ?? null;
                        setEditing(updated);
                      }}>
                      Remover
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  className="input"
                  placeholder="Adicionar etapa..."
                  value={newStep}
                  onChange={(e) => setNewStep(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (!newStep.trim()) return;
                      await addStep(editing.id, newStep.trim());
                      setNewStep('');
                      setEditing(useAssignmentStore.getState().assignments.find((a) => a.id === editing.id) ?? null);
                    }
                  }}
                />
                <button className="btn-secondary" onClick={async () => {
                  if (!newStep.trim()) return;
                  await addStep(editing.id, newStep.trim());
                  setNewStep('');
                  setEditing(useAssignmentStore.getState().assignments.find((a) => a.id === editing.id) ?? null);
                }}>Adicionar</button>
              </div>
            </div>
          )}

          {editing && (
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <LinkedKnowledge targetType="assignment" targetId={editing.id} />
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={discardOpen}
        tone="danger"
        title="Descartar alterações não salvas?"
        description="As alterações feitas neste trabalho ainda não foram salvas. Se fechar agora, elas serão perdidas."
        confirmLabel="Descartar e fechar"
        cancelLabel="Continuar editando"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => { setDiscardOpen(false); closeForm(); }}
      />

      <div className="flex flex-wrap gap-2">
        {([
          ['all', `Todos (${counts.all})`],
          ['pending', `Pendentes (${counts.pending})`],
          ['soon', `Próximos (${counts.soon})`],
          ['overdue', `Atrasados (${counts.overdue})`],
          ['done', `Concluídos (${counts.done})`],
        ] as const).map(([key, label]) => (
          <button key={key} onClick={() => setFilter(key)} className={cn('chip', filter === key && 'chip-active')}>{label}</button>
        ))}
      </div>

      <div className="space-y-3">
        {loading && <div role="status" aria-label="Carregando"><SkeletonList rows={2} /></div>}

        {!loading && filtered.length === 0 && (
          <div className="card p-8 text-center">
            <p className="text-base font-semibold">{assignments.length === 0 ? 'Nenhum trabalho cadastrado' : 'Nada por aqui neste filtro'}</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-muted)]">
              {assignments.length === 0
                ? 'Cadastre um trabalho com prazo e divida em etapas pequenas para facilitar o começo.'
                : 'Tente outro filtro para ver seus trabalhos.'}
            </p>
            {assignments.length === 0 && (
              <button className="btn-primary mt-4" onClick={() => { setEditing(null); setFormOpen(true); }}>Criar primeiro trabalho</button>
            )}
          </div>
        )}

        {filtered.map((a) => {
          const done = isAssignmentDone(a);
          const overdue = isAssignmentOverdue(a, today);
          const doneSteps = a.steps.filter((s) => s.completed).length;
          const totalSteps = a.steps.length;
          const pct = totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;
          const days = a.dueDate ? daysUntil(a.dueDate, today) : null;
          const sm = statusMeta[a.status] ?? statusMeta.not_started!;
          const pm = priorityMeta[a.priority] ?? priorityMeta.medium!;

          return (
            <article key={a.id} className={cn('card-flat p-4 md:p-5', done && 'opacity-70')}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className={cn('text-[15px] font-semibold', done && 'line-through text-[var(--text-muted)]')}>{a.title}</h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {dueLabel(a, today)}
                    {a.teacherName ? ` • ${a.teacherName}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {!done && overdue && <span className="badge badge-danger">Atrasado</span>}
                  {!done && !overdue && days !== null && days >= 0 && days <= 3 && <span className="badge badge-medium">{days === 0 ? 'Hoje' : days === 1 ? 'Amanhã' : `${days} dias`}</span>}
                  <span className={cn('badge', sm.cls)}>{sm.label}</span>
                  <span className={cn('badge', pm.cls)}>{pm.label}</span>
                </div>
              </div>

              {a.description && <p className="mt-2 line-clamp-2 text-sm leading-6 text-[var(--text-muted)]">{a.description}</p>}

              {totalSteps > 0 && (
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>Etapas</span>
                    <span>{doneSteps}/{totalSteps}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-300" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => { setEditing(a); setFormOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Abrir / editar</button>
                {!done && a.status !== 'in_progress' && (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => update(a.id, {
                    title: a.title, description: a.description, teacherName: a.teacherName,
                    dueDate: a.dueDate, priority: a.priority, status: 'in_progress', notes: a.notes,
                  })}>Começar</button>
                )}
                {!done && (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => update(a.id, {
                    title: a.title, description: a.description, teacherName: a.teacherName,
                    dueDate: a.dueDate, priority: a.priority, status: 'delivered', notes: a.notes,
                  })}>Marcar entregue</button>
                )}
                {done && (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => update(a.id, {
                    title: a.title, description: a.description, teacherName: a.teacherName,
                    dueDate: a.dueDate, priority: a.priority, status: 'in_progress', notes: a.notes,
                  })}>Reabrir</button>
                )}
                {confirmId === a.id ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-2.5 py-1 text-xs">
                    <span>Excluir?</span>
                    <button className="font-medium text-[var(--danger)] hover:underline" onClick={async () => { await remove(a.id); setConfirmId(null); }}>Sim</button>
                    <button className="text-[var(--text-muted)] hover:underline" onClick={() => setConfirmId(null)}>Não</button>
                  </span>
                ) : (
                  <button className="btn-ghost ml-auto px-2.5 py-1.5 text-xs text-[var(--danger)]" onClick={() => setConfirmId(a.id)}>Excluir</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function AssignmentForm({ initial, submitLabel, onCancel, onSubmit, onDirtyChange }: {
  initial: AssignmentWithSteps | null;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (v: FormValues) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors, isDirty, isSubmitSuccessful } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial ? {
      title: initial.title, dueDate: initial.dueDate ?? '', priority: initial.priority,
      status: initial.status, teacherName: initial.teacherName, description: initial.description, notes: initial.notes,
    } : { title: '', dueDate: '', priority: 'medium', status: 'not_started', teacherName: '', description: '', notes: '' },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty && !submitting && !isSubmitSuccessful);
  }, [isDirty, submitting, isSubmitSuccessful, onDirtyChange]);

  return (
    <form className="space-y-4" onSubmit={handleSubmit(async (v) => { setSubmitting(true); try { await onSubmit(v); } finally { setSubmitting(false); } })}>
      <div>
        <label className="label" htmlFor="as-title">Título *</label>
        <input id="as-title" className="input" placeholder="Ex.: Trabalho de História" {...register('title')} />
        {errors.title && <p className="mt-1 text-xs text-[var(--danger)]">{errors.title.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="as-due">Prazo de entrega</label>
          <input id="as-due" type="date" className="input" {...register('dueDate')} />
        </div>
        <div>
          <label className="label" htmlFor="as-teacher">Professor(a)</label>
          <input id="as-teacher" className="input" placeholder="Opcional" {...register('teacherName')} />
        </div>
        <div>
          <label className="label" htmlFor="as-priority">Prioridade</label>
          <select id="as-priority" className="input" {...register('priority')}>
            <option value="low">Baixa</option>
            <option value="medium">Média</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="as-status">Status</label>
          <select id="as-status" className="input" {...register('status')}>
            <option value="not_started">Não iniciado</option>
            <option value="in_progress">Em andamento</option>
            <option value="waiting">Aguardando</option>
            <option value="review">Em revisão</option>
            <option value="completed">Concluído</option>
            <option value="delivered">Entregue</option>
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="as-desc">Descrição</label>
        <textarea id="as-desc" className="input min-h-[90px] resize-y py-3" placeholder="O que precisa ser feito?" {...register('description')} />
      </div>

      <div>
        <label className="label" htmlFor="as-notes">Observações</label>
        <textarea id="as-notes" className="input min-h-[70px] resize-y py-3" placeholder="Links, requisitos, anotações..." {...register('notes')} />
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Salvando...' : submitLabel}</button>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancelar</button>
      </div>
    </form>
  );
}

function Metric({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'ok' | 'warn' | 'danger' }) {
  const cls = tone === 'danger' ? 'text-[var(--danger)]' : tone === 'warn' ? 'text-[var(--warn)]' : tone === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--text)]';
  return (
    <div className="panel px-4 py-4">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className={cn('mt-2 text-2xl font-semibold tracking-tight', cls)}>{value}</p>
    </div>
  );
}
