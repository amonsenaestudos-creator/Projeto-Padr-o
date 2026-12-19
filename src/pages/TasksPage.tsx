import { useMemo, useState } from 'react';
import { useTaskStore } from '@/stores/taskStore';
import { TaskForm, TaskItem } from '@/features/tasks/TaskComponents';
import type { TaskWithSubtasks } from '@/types';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { Check } from 'lucide-react';
import { todayISO } from '@/utils/date';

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

  const today = todayISO();

  const submitQuick = async () => {
    const title = quickTitle.trim();
    if (!title) return;
    setSavingQuick(true);
    try {
      await create({ title, dueDate: today, priority: 'medium', category: 'personal', status: 'pending' });
      setQuickTitle('');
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-title">Organização</p>
          <h1 className="page-title mt-2">Tarefas</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">Planeje, acompanhe e conclua o que importa com clareza.</p>
        </div>
        <button
          className="btn-primary"
          onClick={() => { setEditing(null); setShowForm((v) => !v); }}
        >
          {showForm && !editing ? 'Fechar formulário' : 'Nova tarefa'}
        </button>
      </div>

      <form
        className="card flex flex-col gap-2 p-3 sm:flex-row sm:items-center"
        onSubmit={(e) => { e.preventDefault(); void submitQuick(); }}
      >
        <input
          className="input flex-1"
          placeholder="Captura rápida: escreva o título e pressione Enter..."
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          aria-label="Título da nova tarefa"
          maxLength={120}
        />
        <button type="submit" className="btn-primary shrink-0" disabled={savingQuick || !quickTitle.trim()}>
          {savingQuick ? 'Adicionando...' : 'Adicionar'}
        </button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Pendentes" value={counts.pending} />
        <MetricCard label="Hoje" value={counts.today} />
        <MetricCard label="Atrasadas" value={counts.overdue} tone={counts.overdue > 0 ? 'danger' : 'default'} />
        <MetricCard label="Concluídas" value={counts.completed} tone="ok" />
      </div>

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

      <div className="card p-4 md:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {([
              ['all', `Todas (${counts.all})`],
              ['today', `Hoje (${counts.today})`],
              ['pending', `Pendentes (${counts.pending})`],
              ['overdue', `Atrasadas (${counts.overdue})`],
              ['completed', `Concluídas (${counts.completed})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-xl px-3 py-2 text-sm font-medium transition-colors ${filter === key ? 'bg-[var(--accent-muted)] text-[var(--accent)] ring-1 ring-[color-mix(in_srgb,var(--accent)_30%,transparent)]' : 'bg-[var(--bg-muted)] text-[var(--text-muted)] hover:text-[var(--text)]'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="w-full lg:max-w-xs">
            <input
              className="input"
              placeholder="Buscar tarefa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {loading && (
          <div className="card p-5">
            <div className="animate-pulse space-y-3">
              <div className="h-4 w-40 rounded bg-[var(--bg-muted)]" />
              <div className="h-16 rounded-xl bg-[var(--bg-muted)]" />
              <div className="h-16 rounded-xl bg-[var(--bg-muted)]" />
            </div>
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="card p-8 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-muted)] text-[var(--accent)]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 11.5 11 13.5 15.5 9.5" /><rect x="4" y="4" width="16" height="16" rx="4" /></svg>
            </div>
            <p className="text-base font-semibold">Nenhuma tarefa encontrada</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {tasks.length === 0
                ? 'Crie sua primeira tarefa para começar a organizar sua rotina.'
                : 'Ajuste os filtros ou a busca para ver outras tarefas.'}
            </p>
            {tasks.length === 0 && (
              <button className="btn-primary mt-4" onClick={() => { setEditing(null); setShowForm(true); }}>
                Criar primeira tarefa
              </button>
            )}
          </div>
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

function MetricCard({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'danger' | 'ok' }) {
  const valueClass = tone === 'danger' ? 'text-[var(--danger)]' : tone === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--text)]';
  return (
    <div className="panel px-4 py-4">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${valueClass}`}>{value}</p>
    </div>
  );
}
