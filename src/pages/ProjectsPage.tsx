import { useMemo, useState } from 'react';
import { Check, Circle, FolderKanban, Pause, Pencil, Play, Plus, Target, Trash2, X } from 'lucide-react';
import { useProjectStore } from '@/stores/projectStore';
import { useTaskStore } from '@/stores/taskStore';
import { projectProgress } from '@/services/projects';
import type { ProjectStatus, ProjectWithDetails } from '@/types';
import { cn, formatDateBR, todayISO } from '@/utils/date';
import { isTaskPending } from '@/services/priorities';

const STATUS_LABEL: Record<ProjectStatus, string> = { active: 'Ativo', paused: 'Pausado', done: 'Concluído' };
const STATUS_BADGE: Record<ProjectStatus, string> = { active: 'badge-ok', paused: 'badge-warn', done: 'badge-neutral' };
type Filter = 'all' | ProjectStatus;

interface FormState { name: string; objective: string; description: string; dueDate: string; status: ProjectStatus }
const emptyForm: FormState = { name: '', objective: '', description: '', dueDate: '', status: 'active' };

export function ProjectsPage() {
  const projects = useProjectStore((s) => s.projects);
  const loading = useProjectStore((s) => s.loading);
  const create = useProjectStore((s) => s.create);
  const update = useProjectStore((s) => s.update);
  const remove = useProjectStore((s) => s.remove);
  const tasks = useTaskStore((s) => s.tasks);

  const [filter, setFilter] = useState<Filter>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const visible = useMemo(() => projects.filter((p) => filter === 'all' || p.status === filter), [projects, filter]);
  const counts = useMemo(() => ({
    all: projects.length,
    active: projects.filter((p) => p.status === 'active').length,
    paused: projects.filter((p) => p.status === 'paused').length,
    done: projects.filter((p) => p.status === 'done').length,
  }), [projects]);

  const openNew = () => { setEditingId(null); setForm(emptyForm); setError(null); setShowForm(true); };
  const openEdit = (p: ProjectWithDetails) => {
    setEditingId(p.id);
    setForm({ name: p.name, objective: p.objective, description: p.description, dueDate: p.dueDate ?? '', status: p.status });
    setError(null); setShowForm(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Dê um nome ao projeto.'); return; }
    setBusy(true); setError(null);
    try {
      const payload = { name: form.name, objective: form.objective, description: form.description, dueDate: form.dueDate || null, status: form.status };
      if (editingId) await update(editingId, payload); else await create(payload);
      setShowForm(false); setForm(emptyForm); setEditingId(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar o projeto.'); }
    finally { setBusy(false); }
  };

  const setStatus = async (p: ProjectWithDetails, status: ProjectStatus) => {
    setBusy(true);
    try { await update(p.id, { name: p.name, description: p.description, objective: p.objective, dueDate: p.dueDate, status, color: p.color }); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="section-title">Projetos</p>
          <h1 className="page-title mt-2">Projetos & ideias</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            Acompanhe projetos pessoais e de programação com objetivo, etapas, prazo e progresso real. As tarefas do projeto são as mesmas da lista geral — sem duplicar registros.
          </p>
        </div>
        <button className="btn-primary shrink-0" onClick={openNew}><Plus className="h-4 w-4" aria-hidden="true" /> Novo projeto</button>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar projetos">
        {(['all', 'active', 'paused', 'done'] as Filter[]).map((f) => (
          <button key={f} type="button" className={cn('chip', filter === f && 'chip-active')} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'Todos' : STATUS_LABEL[f]} ({counts[f]})
          </button>
        ))}
      </div>

      {showForm && (
        <form onSubmit={(e) => void submit(e)} className="card space-y-4 p-5 md:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{editingId ? 'Editar projeto' : 'Novo projeto'}</h2>
            <button type="button" className="icon-btn !h-9 !w-9" onClick={() => { setShowForm(false); setEditingId(null); }} aria-label="Fechar formulário"><X className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="proj-name">Nome *</label>
              <input id="proj-name" className="input" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: App de controle de estudos" autoFocus />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="proj-objective">Objetivo</label>
              <input id="proj-objective" className="input" maxLength={300} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} placeholder="O que precisa estar pronto para considerar este projeto bem-sucedido?" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="proj-desc">Descrição</label>
              <textarea id="proj-desc" className="input min-h-[84px] resize-y" maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="proj-due">Prazo (opcional)</label>
              <input id="proj-due" type="date" className="input" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="proj-status">Situação</label>
              <select id="proj-status" className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}>
                <option value="active">Ativo</option>
                <option value="paused">Pausado</option>
                <option value="done">Concluído</option>
              </select>
            </div>
          </div>
          {error && <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={busy}><Check className="h-4 w-4" aria-hidden="true" /> {editingId ? 'Salvar alterações' : 'Criar projeto'}</button>
            <button type="button" className="btn-secondary" onClick={() => { setShowForm(false); setEditingId(null); }} disabled={busy}>Cancelar</button>
          </div>
        </form>
      )}

      {!loading && projects.length === 0 && !showForm && (
        <div className="empty-state">
          <FolderKanban className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">Nenhum projeto ainda</p>
          <p className="max-w-md text-sm text-[var(--text-muted)]">Crie um projeto para dar destino a ideias e tarefas maiores — com objetivo, etapas e prazo.</p>
          <button className="btn-primary mt-1" onClick={openNew}><Plus className="h-4 w-4" aria-hidden="true" /> Criar primeiro projeto</button>
        </div>
      )}

      {!loading && projects.length > 0 && visible.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">Nenhum projeto neste filtro.</p>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {visible.map((p) => (
          <ProjectCard
            key={p.id} project={p} tasks={tasks} busy={busy}
            onEdit={() => openEdit(p)} onStatus={(s) => void setStatus(p, s)}
            confirmDelete={confirmId === p.id}
            onAskDelete={() => setConfirmId(p.id)} onCancelDelete={() => setConfirmId(null)}
            onDelete={() => { setBusy(true); void remove(p.id).finally(() => { setConfirmId(null); setBusy(false); }); }}
          />
        ))}
      </div>
    </div>
  );
}

function ProjectCard({ project, tasks, busy, onEdit, onStatus, confirmDelete, onAskDelete, onCancelDelete, onDelete }: {
  project: ProjectWithDetails;
  tasks: ReturnType<typeof useTaskStore.getState>['tasks'];
  busy: boolean;
  onEdit: () => void;
  onStatus: (s: ProjectStatus) => void;
  confirmDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const addStep = useProjectStore((s) => s.addStep);
  const toggleStep = useProjectStore((s) => s.toggleStep);
  const deleteStep = useProjectStore((s) => s.deleteStep);
  const addNote = useProjectStore((s) => s.addNote);
  const deleteNote = useProjectStore((s) => s.deleteNote);
  const createTask = useTaskStore((s) => s.create);

  const [stepTitle, setStepTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);

  const progress = projectProgress(project);
  const linked = tasks.filter((t) => t.projectId === project.id);
  const openLinked = linked.filter(isTaskPending);
  const today = todayISO();
  const overdue = project.status !== 'done' && !!project.dueDate && project.dueDate < today;

  const submitStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepTitle.trim()) return;
    await addStep(project.id, stepTitle);
    setStepTitle('');
  };
  const submitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await addNote(project.id, noteText);
    setNoteText('');
  };
  const submitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setTaskError(null);
    try {
      await createTask({ title: taskTitle, category: 'personal', priority: 'medium', projectId: project.id });
      setTaskTitle('');
    } catch (err) { setTaskError(err instanceof Error ? err.message : 'Não foi possível criar a tarefa.'); }
  };

  return (
    <article className="card flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-[-0.01em]">{project.name}</h2>
            <span className={cn('badge', STATUS_BADGE[project.status])}>{STATUS_LABEL[project.status]}</span>
            {overdue && <span className="badge badge-danger">Prazo vencido</span>}
          </div>
          {project.objective && (
            <p className="mt-1.5 flex items-start gap-1.5 text-sm text-[var(--text-muted)]"><Target className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {project.objective}</p>
          )}
          {project.description && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text-muted)]">{project.description}</p>}
          {project.dueDate && <p className="mt-1.5 text-xs text-[var(--text-muted)]">Prazo: {formatDateBR(project.dueDate)}</p>}
        </div>
        <div className="flex shrink-0 gap-1">
          <button className="icon-btn !h-9 !w-9" onClick={onEdit} aria-label={`Editar projeto ${project.name}`} title="Editar"><Pencil className="h-4 w-4" aria-hidden="true" /></button>
          {project.status === 'active'
            ? <button className="icon-btn !h-9 !w-9" onClick={() => onStatus('paused')} aria-label="Pausar projeto" title="Pausar" disabled={busy}><Pause className="h-4 w-4" aria-hidden="true" /></button>
            : <button className="icon-btn !h-9 !w-9" onClick={() => onStatus('active')} aria-label="Retomar projeto" title="Retomar" disabled={busy}><Play className="h-4 w-4" aria-hidden="true" /></button>}
          <button className="icon-btn !h-9 !w-9" onClick={onAskDelete} aria-label={`Excluir projeto ${project.name}`} title="Excluir"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      </div>

      {confirmDelete && (
        <div className="callout callout-danger mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--danger)]">Excluir o projeto? As tarefas ligadas a ele são mantidas (sem vínculo).</p>
          <div className="flex gap-2">
            <button className="btn-danger !min-h-9 !px-3 text-xs" onClick={onDelete} disabled={busy}>Excluir projeto</button>
            <button className="btn-secondary !min-h-9 !px-3 text-xs" onClick={onCancelDelete}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Progresso das etapas</span>
          <span className="tabular">{progress.done}/{progress.total} · {progress.pct}%</span>
        </div>
        <div className="progress mt-1.5"><div className="progress-bar" style={{ width: `${progress.pct}%` }} /></div>
      </div>

      <div className="mt-4">
        <p className="section-title">Etapas</p>
        {project.steps.length === 0 && <p className="mt-1.5 text-sm text-[var(--text-muted)]">Sem etapas ainda. Divida o projeto em passos pequenos.</p>}
        <ul className="mt-2 space-y-1.5">
          {project.steps.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <button
                className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', s.completed ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)]')}
                onClick={() => void toggleStep(s.id)} aria-pressed={s.completed} aria-label={`${s.completed ? 'Desmarcar' : 'Concluir'} etapa ${s.title}`}
              >
                {s.completed ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /> : <Circle className="h-2 w-2 opacity-0" aria-hidden="true" />}
              </button>
              <span className={cn('min-w-0 flex-1 break-words text-sm', s.completed && 'text-[var(--text-muted)] line-through')}>{s.title}</span>
              <button className="icon-btn !h-8 !w-8" onClick={() => void deleteStep(s.id)} aria-label={`Remover etapa ${s.title}`}><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <form onSubmit={(e) => void submitStep(e)} className="mt-2.5 flex gap-2">
          <input className="input !min-h-10 text-sm" placeholder="Nova etapa…" maxLength={200} value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} aria-label="Nova etapa" />
          <button type="submit" className="btn-secondary !min-h-10 shrink-0 !px-3" disabled={!stepTitle.trim()}><Plus className="h-4 w-4" aria-hidden="true" /> Adicionar</button>
        </form>
      </div>

      <div className="mt-4">
        <p className="section-title">Tarefas do projeto ({openLinked.length} em aberto{linked.length !== openLinked.length ? ` · ${linked.length} no total` : ''})</p>
        {linked.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {linked.slice(0, 8).map((t) => (
              <li key={t.id} className={cn('flex items-start gap-2 text-sm', !isTaskPending(t) && 'text-[var(--text-muted)] line-through')}>
                <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words">{t.title}{t.dueDate ? <span className="text-[var(--text-muted)]"> · {formatDateBR(t.dueDate)}</span> : null}</span>
              </li>
            ))}
            {linked.length > 8 && <li className="text-xs text-[var(--text-muted)]">… e mais {linked.length - 8} tarefa(s) na lista geral.</li>}
          </ul>
        )}
        <form onSubmit={(e) => void submitTask(e)} className="mt-2.5 flex gap-2">
          <input className="input !min-h-10 text-sm" placeholder="Adicionar tarefa a este projeto…" maxLength={200} value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} aria-label="Nova tarefa do projeto" />
          <button type="submit" className="btn-secondary !min-h-10 shrink-0 !px-3" disabled={!taskTitle.trim()}><Plus className="h-4 w-4" aria-hidden="true" /> Tarefa</button>
        </form>
        {taskError && <p className="mt-1 text-xs text-[var(--danger)]" role="alert">{taskError}</p>}
      </div>

      <div className="mt-4">
        <p className="section-title">Anotações do projeto</p>
        {project.notes.length === 0 && <p className="mt-1.5 text-sm text-[var(--text-muted)]">Nenhuma anotação ainda.</p>}
        <ul className="mt-2 space-y-1.5">
          {project.notes.map((n) => (
            <li key={n.id} className="card-flat flex items-start justify-between gap-2 p-2.5 text-sm">
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{n.content}</span>
              <button className="icon-btn !h-8 !w-8" onClick={() => void deleteNote(n.id)} aria-label="Excluir anotação"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <form onSubmit={(e) => void submitNote(e)} className="mt-2.5 flex gap-2">
          <input className="input !min-h-10 text-sm" placeholder="Escrever anotação…" maxLength={1000} value={noteText} onChange={(e) => setNoteText(e.target.value)} aria-label="Nova anotação do projeto" />
          <button type="submit" className="btn-secondary !min-h-10 shrink-0 !px-3" disabled={!noteText.trim()}><Plus className="h-4 w-4" aria-hidden="true" /> Anotar</button>
        </form>
      </div>
    </article>
  );
}
