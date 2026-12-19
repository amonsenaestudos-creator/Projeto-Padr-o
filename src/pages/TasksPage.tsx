import { useMemo, useState } from 'react';
import { useTaskStore } from '@/stores/taskStore';
import { TaskForm, TaskItem } from '@/features/tasks/TaskComponents';
import type { TaskWithSubtasks } from '@/types';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { describeParsed, parseTaskText } from '@/services/assistant';
import { Check, ListChecks, Search, X } from 'lucide-react';
import { cn, todayISO } from '@/utils/date';
import { EmptyState, PageHeader, SkeletonList, StatusMessage } from '@/components/ui';
import { useSaveStatus } from '@/hooks/useSaveStatus';

type Filter = 'all' | 'today' | 'pending' | 'completed' | 'overdue';

export function TasksPage() {
  const tasks = useTaskStore((s) => s.tasks);
  const loading = useTaskStore((s) => s.loading);
  const create = useTaskStore((s) => s.create);
  const update = useTaskStore((s) => s.update);
  const addSubtask = useTaskStore((s) => s.addSubtask);
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask);
  const deleteSubtask = useTaskStore((s) => s.deleteSubtask);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TaskWithSubtasks | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const save = useSaveStatus();

  const today = todayISO();

  const submitQuick = async () => {
    const raw = quickTitle.trim();
    if (!raw) { setQuickError('Escreva algo para lembrar depois.'); return; }
    const parsed = parseTaskText(raw, today);
    setQuickError(null);
    setSavingQuick(true);
    try {
      await create({
        title: parsed.title,
        dueDate: parsed.dueDate ?? today,
        dueTime: parsed.dueTime,
        priority: parsed.priority,
        category: parsed.category,
        estimatedMinutes: parsed.estimatedMinutes,
        status: 'pending',
      });
      const when = describeParsed(parsed, today);
      setQuickTitle('');
      save.show(when ? `“${parsed.title}” — ${when}.` : 'Tarefa criada com prazo para hoje.', 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível salvar a tarefa. Tente de novo.');
    } finally {
      setSavingQuick(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (q) {
        const hay = `${t.title} ${t.description} ${t.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      switch (filter) {
        case 'today': return t.dueDate === today && t.status !== 'cancelled';
        case 'pending': return isTaskPending(t);
        case 'completed': return t.status === 'completed';
        case 'overdue': return isTaskOverdue(t, today);
        default: return true;
      }
    });
  }, [tasks, filter, search, today]);

  const counts = useMemo(() => ({
    all: tasks.length,
    today: tasks.filter((t) => t.dueDate === today && t.status !== 'cancelled').length,
    pending: tasks.filter((t) => isTaskPending(t)).length,
    completed: tasks.filter((t) => t.status === 'completed').length,
    overdue: tasks.filter((t) => isTaskOverdue(t, today)).length,
  }), [tasks, today]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Organização"
        title="Tarefas"
        description="Planeje, acompanhe e conclua o que importa. O resto pode esperar."
        actions={(
          <button
            type="button"
            className="btn-primary"
            aria-expanded={showForm || !!editing}
            onClick={() => { setEditing(null); setShowForm((v) => !v); }}
          >
            {showForm && !editing ? 'Fechar formulário' : 'Nova tarefa'}
          </button>
        )}
      />

      <form
        className="card p-3"
        onSubmit={(e) => { e.preventDefault(); void submitQuick(); }}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            className={cn('input flex-1', quickError && 'input-invalid')}
            placeholder="Captura rápida: “estudar inglês amanhã 19h”"
            value={quickTitle}
            onChange={(e) => { setQuickTitle(e.target.value); if (quickError) setQuickError(null); }}
            aria-label="Título da nova tarefa"
            aria-invalid={quickError ? true : undefined}
            aria-describedby={quickError ? 'quick-task-error' : undefined}
            maxLength={120}
          />
          <button type="submit" className="btn-primary shrink-0" disabled={savingQuick}>
            {savingQuick ? 'Adicionando...' : 'Adicionar'}
          </button>
        </div>
        {quickError && <p id="quick-task-error" className="field-error">{quickError}</p>}
        <StatusMessage className="mt-2" message={save.message} tone={save.tone} />
      </form>

      {(showForm || editing) && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Nova tarefa'}</p>
              <h2 className="mt-2 text-lg font-semibold">{editing ? 'Editar tarefa' : 'Criar tarefa'}</h2>
            </div>
            {editing && (
              <button className="btn-ghost text-xs" onClick={() => { setEditing(null); setShowForm(false); }}>Fechar</button>
            )}
          </div>
          <TaskForm
            initial={editing}
            submitLabel={editing ? 'Salvar alterações' : 'Criar tarefa'}
            onCancel={() => { setEditing(null); setShowForm(false); }}
            onSubmit={async (values) => {
              const minutesRaw = (values.estimatedMinutes ?? '').trim();
              const minutes = minutesRaw === '' ? null : Math.max(1, Math.min(1440, Math.round(Number(minutesRaw.replace(',', '.')))));
              const payload = {
                title: values.title,
                description: values.description || '',
                dueDate: values.dueDate || null,
                dueTime: values.dueTime || null,
                priority: values.priority,
                category: values.category,
                status: values.status,
                estimatedMinutes: minutes !== null && Number.isFinite(minutes) ? minutes : null,
                preferredTime: values.preferredTime || null,
                flexibility: values.flexibility ?? 'flexible',
                repeatRule: values.repeatRule ?? 'none',
                repeatDays: (values.repeatRule === 'weekly' || values.repeatRule === 'custom') && (values.repeatDays?.length ?? 0) > 0
                  ? (values.repeatDays ?? []).map(String)
                  : null,
              };
              if (editing) {
                await update(editing.id, payload);
                setEditing(null);
                setShowForm(false);
              } else {
                await create(payload);
                setShowForm(false);
              }
            }}
          />

          {editing && (
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Subtarefas</h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">Divida a tarefa em etapas menores.</p>
                </div>
                <span className="text-xs text-[var(--text-muted)]">
                  {editing.subtasks.filter((s) => s.completed).length}/{editing.subtasks.length}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {editing.subtasks.length === 0 && (
                  <p className="rounded-xl border border-dashed border-[var(--border)] px-3 py-3 text-sm text-[var(--text-muted)]">Nenhuma subtarefa ainda.</p>
                )}
                {editing.subtasks.map((sub) => (
                  <div key={sub.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-muted)] px-3 py-2.5">
                    <button
                      className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${sub.completed ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] bg-transparent hover:border-[var(--accent)]'}`}
                      aria-label={sub.completed ? 'Desmarcar subtarefa' : 'Concluir subtarefa'}
                      onClick={async () => {
                        await toggleSubtask(sub.id, editing.id);
                        const updated = useTaskStore.getState().tasks.find((t) => t.id === editing.id) ?? null;
                        setEditing(updated);
                      }}
                    >
                      {sub.completed && <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />}
                    </button>
                    <span className={`flex-1 text-sm ${sub.completed ? 'text-[var(--text-muted)] line-through' : ''}`}>{sub.title}</span>
                    <button
                      className="text-xs text-[var(--danger)] hover:text-[var(--danger)]"
                      onClick={async () => {
                        await deleteSubtask(sub.id, editing.id);
                        const updated = useTaskStore.getState().tasks.find((t) => t.id === editing.id) ?? null;
                        setEditing(updated);
                      }}
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  className="input"
                  placeholder="Nova subtarefa..."
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (!newSubtask.trim()) return;
                      await addSubtask(editing.id, newSubtask.trim());
                      setNewSubtask('');
                      const updated = useTaskStore.getState().tasks.find((t) => t.id === editing.id) ?? null;
                      setEditing(updated);
                    }
                  }}
                />
                <button
                  className="btn-secondary"
                  onClick={async () => {
                    if (!newSubtask.trim()) return;
                    await addSubtask(editing.id, newSubtask.trim());
                    setNewSubtask('');
                    const updated = useTaskStore.getState().tasks.find((t) => t.id === editing.id) ?? null;
                    setEditing(updated);
                  }}
                >
                  Adicionar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card p-3.5 md:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Filtrar tarefas">
            {([
              ['all', 'Todas', counts.all],
              ['today', 'Hoje', counts.today],
              ['pending', 'Pendentes', counts.pending],
              ['overdue', 'Atrasadas', counts.overdue],
              ['completed', 'Concluídas', counts.completed],
            ] as const).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={cn('chip shrink-0', filter === key && 'chip-active')}
              >
                {label}
                <span className={cn('tabular text-[11px]', filter === key ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]')}>{count}</span>
              </button>
            ))}
          </div>
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" aria-hidden="true" />
            <input
              className="input !pl-9 !pr-9"
              placeholder="Buscar tarefa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar tarefa"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-soft)] hover:bg-[var(--bg-muted)] hover:text-[var(--text)]"
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {loading && <div role="status" aria-label="Carregando tarefas"><SkeletonList rows={3} /></div>}

        {!loading && filtered.length === 0 && (
          <EmptyState
            icon={ListChecks}
            title={tasks.length === 0 ? 'Nenhuma tarefa ainda' : 'Nada com esse filtro'}
            description={tasks.length === 0
              ? 'Comece por uma coisa só: o que precisa acontecer hoje?'
              : 'Ajuste o filtro ou limpe a busca para ver outras tarefas.'}
            action={tasks.length === 0
              ? <button type="button" className="btn-primary" onClick={() => { setEditing(null); setShowForm(true); }}>Criar primeira tarefa</button>
              : <button type="button" className="btn-secondary" onClick={() => { setFilter('all'); setSearch(''); }}>Limpar filtros</button>}
          />
        )}

        {filtered.map((task) => (
          <TaskItem
            key={task.id}
            task={task}
            onEdit={(t) => {
              setEditing(t);
              setShowForm(true);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ))}
      </div>
    </div>
  );
}
