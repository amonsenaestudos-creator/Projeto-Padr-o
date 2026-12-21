import { useEffect, useMemo, useState } from 'react';
import { useTaskStore } from '@/stores/taskStore';
import { TaskForm, TaskItem } from '@/features/tasks/TaskComponents';
import type { Task, TaskWithSubtasks } from '@/types';
import type { TaskInput } from '@/services/tasks';
import { isTaskOverdue, isTaskPending } from '@/services/priorities';
import { describeParsed, parseTaskText } from '@/services/assistant';
import { Check, FileDown, ListChecks, RotateCcw, Search, SquareCheck, Trash2, X } from 'lucide-react';
import { cn, todayISO } from '@/utils/date';
import { ConfirmDialog, EmptyState, PageHeader, SkeletonList, StatusMessage } from '@/components/ui';
import { BatchBar } from '@/components/BatchBar';
import {
  describeBatchOutcome, exportSelectedTasks, isBatchComplete, pruneSelection, runBatch, selectRange, toggleId,
  type BatchOutcome,
} from '@/services/batch';
import { downloadTextFile } from '@/services/dataTransfer';
import { LinkedKnowledge } from '@/components/LinkedKnowledge';
import { useSaveStatus } from '@/hooks/useSaveStatus';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { listRecentDeletionsOf, removeRecentDeletion, type RecentDeletion } from '@/services/recentDeletions';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseCustomization } from '@/services/customization';

type Filter = 'all' | 'today' | 'pending' | 'completed' | 'overdue';

interface BatchNote {
  tone: 'ok' | 'danger' | 'info';
  text: string;
  undo?: () => Promise<void>;
}

/** Converte a tarefa completa no formato aceito pelo update (sem perder campos). */
function taskInputOf(task: TaskWithSubtasks): TaskInput {
  let repeatDays: string[] | null = null;
  if (task.repeatDays) {
    try {
      const parsed = JSON.parse(task.repeatDays);
      if (Array.isArray(parsed)) repeatDays = parsed.map(String);
    } catch {
      repeatDays = null;
    }
  }
  return {
    title: task.title,
    description: task.description,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
    priority: task.priority,
    category: task.category,
    status: task.status,
    repeatRule: task.repeatRule,
    repeatDays,
    reminderMinutes: task.reminderMinutes,
    estimatedMinutes: task.estimatedMinutes,
    projectId: task.projectId,
    preferredTime: task.preferredTime,
    availableDays: task.availableDays,
    flexibility: task.flexibility,
  };
}

export function TasksPage() {
  const tasks = useTaskStore((s) => s.tasks);
  const loading = useTaskStore((s) => s.loading);
  const create = useTaskStore((s) => s.create);
  const update = useTaskStore((s) => s.update);
  const addSubtask = useTaskStore((s) => s.addSubtask);
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask);
  const deleteSubtask = useTaskStore((s) => s.deleteSubtask);
  const restoreDeleted = useTaskStore((s) => s.restoreDeleted);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TaskWithSubtasks | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [pendingEdit, setPendingEdit] = useState<TaskWithSubtasks | null>(null);
  const [recent, setRecent] = useState<RecentDeletion<'task'>[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(() => parseCustomization(useSettingsStore.getState().values.customization, useSettingsStore.getState().values).modules.tasks.defaultFilter);
  const [search, setSearch] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const save = useSaveStatus();

  /* ------------------------- operações em lote ------------------------- */
  const removeTask = useTaskStore((s) => s.remove);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchNote, setBatchNote] = useState<BatchNote | null>(null);
  const [batchConfirm, setBatchConfirm] = useState<{ title: string; description: string; confirmLabel: string; run: () => Promise<void> } | null>(null);

  useEffect(() => {
    setSelected((prev) => {
      const next = pruneSelection(prev, tasks.map((t) => t.id));
      return next.size === prev.size ? prev : next;
    });
  }, [tasks]);

  const today = todayISO();
  const formOpen = showForm || !!editing;

  useEffect(() => { setRecent(listRecentDeletionsOf('task')); }, [tasks]);
  useUnsavedChanges(formDirty && formOpen);

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
    setFormDirty(false);
  };

  const requestClose = () => {
    if (formDirty) { setPendingEdit(null); setDiscardOpen(true); }
    else closeForm();
  };

  const requestEdit = (task: TaskWithSubtasks) => {
    if (formOpen && formDirty && editing?.id !== task.id) {
      setPendingEdit(task);
      setDiscardOpen(true);
      return;
    }
    setEditing(task);
    setFormDirty(false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const restoreRecent = async (deletionId: string, label: string) => {
    setRestoringId(deletionId);
    try {
      await restoreDeleted(deletionId);
      setRecent(listRecentDeletionsOf('task'));
      save.show(`“${label}” restaurada.`, 'ok');
    } catch (err) {
      save.error(err, 'Não foi possível restaurar a tarefa.');
    } finally {
      setRestoringId(null);
    }
  };

  const dismissRecent = (deletionId: string) => {
    removeRecentDeletion(deletionId);
    setRecent(listRecentDeletionsOf('task'));
  };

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
      save.show(when ? `“${parsed.title}”, ${when}.` : 'Tarefa criada com prazo para hoje.', 'ok');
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

  const filteredIds = useMemo(() => filtered.map((t) => t.id), [filtered]);
  const selectedTasks = useMemo(() => tasks.filter((t) => selected.has(t.id)), [tasks, selected]);

  const startSelecting = () => { setSelecting(true); setSelected(new Set()); setAnchor(null); setBatchNote(null); };
  const exitSelecting = () => { setSelecting(false); setSelected(new Set()); setAnchor(null); setBatchNote(null); };
  const clearSelection = () => { setSelected(new Set()); setAnchor(null); };
  const toggleSelect = (id: string, extend: boolean) => {
    setSelected((prev) => (extend ? selectRange(filteredIds, anchor, id, prev) : toggleId(prev, id)));
    setAnchor(id);
  };
  const selectAllVisible = () => setSelected(new Set(filteredIds));

  const runTaskBatch = async (
    verb: string,
    participle: string,
    action: (task: TaskWithSubtasks) => Promise<void>,
  ): Promise<BatchOutcome | null> => {
    const targets = selectedTasks;
    if (targets.length === 0) return null;
    setBatchBusy(true);
    setBatchNote(null);
    const byId = new Map(targets.map((t) => [t.id, t] as const));
    const outcome = await runBatch(targets.map((t) => t.id), async (id) => {
      const task = byId.get(id);
      if (!task) throw new Error('Tarefa não encontrada.');
      await action(task);
    });
    setBatchNote({
      tone: outcome.failed.length ? 'danger' : 'ok',
      text: describeBatchOutcome(outcome, verb, participle, 'tarefa', 'tarefas'),
    });
    if (isBatchComplete(outcome)) setSelected(new Set());
    setBatchBusy(false);
    return outcome;
  };

  const batchSetStatus = async (status: Task['status']) => {
    const done = status === 'completed';
    await runTaskBatch(done ? 'concluir' : 'reabrir', done ? 'concluída(s)' : 'reaberta(s)', async (task) => {
      await update(task.id, { ...taskInputOf(task), status });
    });
  };

  const batchSetPriority = async (priority: Task['priority']) => {
    await runTaskBatch('priorizar', 'priorizada(s)', async (task) => {
      await update(task.id, { ...taskInputOf(task), priority });
    });
  };

  const batchExport = async () => {
    const targets = selectedTasks;
    if (targets.length === 0) return;
    setBatchBusy(true);
    setBatchNote(null);
    try {
      const result = await exportSelectedTasks(targets.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate })));
      if (result.count === 0) {
        setBatchNote({ tone: 'danger', text: 'Nenhuma das tarefas selecionadas foi encontrada para exportar. Nada foi baixado.' });
        return;
      }
      downloadTextFile(result.filename, result.json, 'application/json;charset=utf-8');
      setBatchNote({
        tone: result.missing ? 'danger' : 'ok',
        text: result.missing
          ? `Exportação parcial: ${result.count} de ${targets.length} tarefas foram para “${result.filename}”; ${result.missing} não foram encontradas.`
          : `Arquivo “${result.filename}” baixado com ${result.count} tarefa(s) no formato central-rotina, prontas para reimportar.`,
      });
    } catch (err) {
      setBatchNote({ tone: 'danger', text: err instanceof Error ? err.message : 'Não foi possível exportar as tarefas selecionadas.' });
    } finally {
      setBatchBusy(false);
    }
  };

  const askBatchDelete = () => {
    const targets = selectedTasks;
    if (targets.length === 0) return;
    setBatchConfirm({
      title: 'Excluir tarefas selecionadas?',
      description: `${targets.length} ${targets.length === 1 ? 'tarefa vai' : 'tarefas vão'} para a lixeira, com as subtarefas. Logo após a exclusão você pode desfazer pelo botão “Desfazer”.`,
      confirmLabel: 'Excluir selecionadas',
      run: async () => {
        const before = new Set(listRecentDeletionsOf('task').map((entry) => entry.id));
        const outcome = await runTaskBatch('excluir', 'excluída(s)', async (task) => { await removeTask(task.id); });
        const fresh = listRecentDeletionsOf('task').filter((entry) => !before.has(entry.id));
        if (outcome && fresh.length > 0) {
          setBatchNote((prev) => (prev ? {
            ...prev,
            undo: async () => {
              const undoOutcome = await runBatch(fresh.map((entry) => entry.id), async (deletionId) => { await restoreDeleted(deletionId); });
              setBatchNote({
                tone: undoOutcome.failed.length ? 'danger' : 'ok',
                text: undoOutcome.failed.length
                  ? `Restauração parcial: ${undoOutcome.succeeded.length} de ${undoOutcome.total} restaurada(s); ${undoOutcome.failed.length} falharam.`
                  : `${undoOutcome.succeeded.length} ${undoOutcome.succeeded.length === 1 ? 'tarefa restaurada' : 'tarefas restauradas'} da lixeira.`,
              });
            },
          } : prev));
        }
      },
    });
  };

  const handleBatchUndo = async () => {
    const undo = batchNote?.undo;
    if (!undo) return;
    setBatchBusy(true);
    try {
      await undo();
    } catch (err) {
      setBatchNote({ tone: 'danger', text: err instanceof Error ? err.message : 'Não foi possível desfazer.' });
    } finally {
      setBatchBusy(false);
    }
  };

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
            aria-expanded={formOpen}
            onClick={() => { if (formOpen) requestClose(); else { setEditing(null); setFormDirty(false); setShowForm(true); } }}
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

      {recent.length > 0 && (
        <section className="card border-[color-mix(in_srgb,var(--accent)_22%,var(--border))] p-3.5" aria-label="Exclusões recentes de tarefas">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-muted)] text-[var(--accent)]">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Exclusões recentes</p>
              <p className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">Apagou por engano? Restaure a tarefa com subtarefas enquanto ela estiver aqui.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {recent.slice(0, 3).map((entry) => (
                  <span key={entry.id} className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] py-1 pl-3 pr-1">
                    <span className="max-w-[180px] truncate text-xs font-medium">{entry.label}</span>
                    <button
                      type="button"
                      className="btn-secondary !min-h-8 !px-2.5 !text-[11.5px]"
                      onClick={() => void restoreRecent(entry.id, entry.label)}
                      disabled={restoringId !== null}
                    >
                      {restoringId === entry.id ? 'Restaurando…' : 'Restaurar'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn !h-8 !w-8"
                      onClick={() => dismissRecent(entry.id)}
                      aria-label={`Dispensar exclusão de ${entry.label}`}
                      disabled={restoringId !== null}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {formOpen && (
        <div className="card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="section-title">{editing ? 'Edição' : 'Nova tarefa'}</p>
              <h2 className="mt-2 text-lg font-semibold">{editing ? 'Editar tarefa' : 'Criar tarefa'}</h2>
            </div>
            <button className="btn-ghost text-xs" onClick={requestClose}>Fechar</button>
          </div>
          <TaskForm
            key={editing?.id ?? 'nova'}
            initial={editing}
            submitLabel={editing ? 'Salvar alterações' : 'Criar tarefa'}
            onDirtyChange={setFormDirty}
            onCancel={requestClose}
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
                closeForm();
              } else {
                await create(payload);
                closeForm();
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

          {editing && (
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <LinkedKnowledge targetType="task" targetId={editing.id} />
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
          <div className="flex w-full items-center gap-2 lg:w-auto">
            <div className="relative min-w-0 flex-1 lg:w-72">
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
            {!selecting ? (
              <button
                type="button"
                className="btn-secondary shrink-0 !min-h-10 !px-3 !text-xs"
                onClick={startSelecting}
                disabled={filtered.length === 0}
                aria-pressed={false}
              >
                <SquareCheck className="h-4 w-4" aria-hidden="true" /> Selecionar
              </button>
            ) : (
              <button type="button" className="btn-secondary shrink-0 !min-h-10 !px-3 !text-xs" onClick={exitSelecting} aria-pressed>
                Sair da seleção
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

        {filtered.map((task) => (selecting ? (
          <div key={task.id} className="flex items-start gap-2">
            <button
              type="button"
              role="checkbox"
              aria-checked={selected.has(task.id)}
              aria-label={`Selecionar tarefa ${task.title}`}
              className="batch-check"
              onClick={(e) => toggleSelect(task.id, e.shiftKey)}
            >
              {selected.has(task.id) && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
            </button>
            <div className="min-w-0 flex-1">
              <TaskItem task={task} onEdit={requestEdit} />
            </div>
          </div>
        ) : (
          <TaskItem key={task.id} task={task} onEdit={requestEdit} />
        )))}
      </div>

      {selecting && (
        <BatchBar
          count={selected.size}
          total={filteredIds.length}
          noun={['tarefa', 'tarefas']}
          onSelectAll={selectAllVisible}
          onClear={clearSelection}
          onExit={exitSelecting}
          busy={batchBusy}
          note={batchNote}
          onUndo={() => void handleBatchUndo()}
          onDismissNote={() => setBatchNote(null)}
        >
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchSetStatus('completed')} disabled={batchBusy || selected.size === 0}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Concluir
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchSetStatus('pending')} disabled={batchBusy || selected.size === 0}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reabrir
          </button>
          <select
            aria-label="Alterar prioridade das tarefas selecionadas"
            className="input !min-h-9 !w-auto !py-1 !text-xs"
            value=""
            disabled={batchBusy || selected.size === 0}
            onChange={(e) => { const value = e.target.value; if (value) void batchSetPriority(value as Task['priority']); }}
          >
            <option value="">Prioridade…</option>
            <option value="low">Baixa</option>
            <option value="medium">Média</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </select>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs" onClick={() => void batchExport()} disabled={batchBusy || selected.size === 0}>
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> Exportar JSON
          </button>
          <button type="button" className="btn-secondary !min-h-9 !px-3 !text-xs text-[var(--danger)]" onClick={askBatchDelete} disabled={batchBusy || selected.size === 0}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
          </button>
        </BatchBar>
      )}

      <ConfirmDialog
        open={Boolean(batchConfirm)}
        tone="danger"
        title={batchConfirm?.title ?? ''}
        description={batchConfirm?.description}
        confirmLabel={batchConfirm?.confirmLabel ?? 'Confirmar'}
        busy={batchBusy}
        onCancel={() => setBatchConfirm(null)}
        onConfirm={() => { const action = batchConfirm?.run; setBatchConfirm(null); if (action) void action(); }}
      />

      <ConfirmDialog
        open={discardOpen}
        tone="danger"
        title="Descartar alterações não salvas?"
        description={pendingEdit
          ? `Você tem alterações em “${editing?.title ?? 'tarefa'}” que ainda não foram salvas. Abrir “${pendingEdit.title}” descarta essas mudanças.`
          : 'As alterações feitas neste formulário ainda não foram salvas. Se fechar agora, elas serão perdidas.'}
        confirmLabel="Descartar e fechar"
        cancelLabel="Continuar editando"
        onCancel={() => { setDiscardOpen(false); setPendingEdit(null); }}
        onConfirm={() => {
          setDiscardOpen(false);
          if (pendingEdit) {
            setEditing(pendingEdit);
            setPendingEdit(null);
            setFormDirty(false);
            setShowForm(true);
          } else closeForm();
        }}
      />
    </div>
  );
}
