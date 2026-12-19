import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, Search, Sparkles, X } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useNoteStore } from '@/stores/noteStore';
import { useEventStore } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useHabitStore } from '@/stores/habitStore';
import { useProjectStore } from '@/stores/projectStore';
import { useRoutineStore } from '@/stores/routineStore';
import { globalSearch, type SearchResult } from '@/services/search';
import {
  listJournal, listLeisure, listSkills, listTracks, listTransactions,
  type FinanceTx, type JournalEntry, type LearningTrack, type LeisureItem, type Skill,
} from '@/services/life';
import { cn, todayISO } from '@/utils/date';
import { addDaysISO } from '@/services/smartPlanner';
import { describeParsed, parseTaskText } from '@/services/assistant';

const GROUPS: SearchResult['group'][] = ['Tarefas', 'Projetos', 'Trabalhos', 'Compromissos', 'Disciplinas', 'Finanças', 'Desenvolvimento', 'Lazer', 'Diário', 'Anotações', 'Hábitos', 'Rotinas'];

export function SearchCommand({ open, onClose }: { open: boolean; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(0);

  const tasks = useTaskStore((s) => s.tasks);
  const notes = useNoteStore((s) => s.notes);
  const events = useEventStore((s) => s.events);
  const assignments = useAssignmentStore((s) => s.assignments);
  const subjects = useAcademicsStore((s) => s.subjects);
  const habits = useHabitStore((s) => s.habits);
  const projects = useProjectStore((s) => s.projects);
  const routines = useRoutineStore((s) => s.routines);
  const [finance, setFinance] = useState<FinanceTx[]>([]);
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [leisure, setLeisure] = useState<LeisureItem[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    setReady(false);
    const today = todayISO();
    void Promise.allSettled([
      useTaskStore.getState().load(),
      useNoteStore.getState().load(),
      useAssignmentStore.getState().load(),
      useAcademicsStore.getState().load(),
      useHabitStore.getState().load(),
      useProjectStore.getState().load(),
      useRoutineStore.getState().load(today),
      useEventStore.getState().loadRange(today, addDaysISO(today, 60)),
      listTransactions().then(setFinance),
      listTracks().then(setTracks),
      listSkills().then(setSkills),
      listLeisure().then(setLeisure),
      listJournal().then(setJournal),
    ]).then(() => setReady(true));
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return globalSearch(query, { tasks, notes, events, assignments, subjects, habits, projects, routines, finance, tracks, skills, leisure, journal }, 6);
  }, [query, tasks, notes, events, assignments, subjects, habits, projects, routines, finance, tracks, skills, leisure, journal]);

  useEffect(() => { setActive(0); }, [query]);

  // Ação inteligente: qualquer frase vira tarefa, já com data/hora entendidas.
  const canCreate = query.trim().length >= 3;
  const draft = useMemo(() => (canCreate ? parseTaskText(query) : null), [canCreate, query]);
  const totalItems = results.length + (canCreate ? 1 : 0);

  if (!open) return null;

  const createFromQuery = async () => {
    if (!draft) return;
    await useTaskStore.getState().create({
      title: draft.title,
      dueDate: draft.dueDate ?? todayISO(),
      dueTime: draft.dueTime,
      priority: draft.priority,
      category: draft.category,
      estimatedMinutes: draft.estimatedMinutes,
      status: 'pending',
    });
    onClose();
    navigate('/tarefas');
  };

  const go = (result: SearchResult) => {
    onClose();
    navigate(result.to);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(totalItems - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && canCreate && active === 0) { e.preventDefault(); void createFromQuery(); }
    else if (e.key === 'Enter' && results[active - (canCreate ? 1 : 0)]) { e.preventDefault(); go(results[active - (canCreate ? 1 : 0)]!); }
  };

  let flatIndex = canCreate ? 0 : -1;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/45 px-3 pt-[8vh] backdrop-blur-sm sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Busca global">
      <button className="absolute inset-0 cursor-default" aria-label="Fechar busca" onClick={onClose} tabIndex={-1} />
      <div className="relative w-full max-w-2xl overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--bg-elev)] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
          <Search className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--text-soft)]"
            placeholder="Buscar tarefas, projetos, matérias, gastos, trilhas, lazer, diário…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label="Texto da busca"
          />
          <button className="icon-btn !h-8 !w-8" onClick={onClose} aria-label="Fechar busca"><X className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              <p className="font-medium text-[var(--text)]">Busca global</p>
              <p className="mt-1">Digite para buscar em todas as áreas. Use <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">↑</kbd> <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">↓</kbd> e <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">Enter</kbd>.</p>
            </div>
          ) : (
          <>
          {draft && (
            <div className="mb-1">
              <p className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Ação rápida</p>
              <button
                className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', active === 0 ? 'bg-[var(--accent-muted)]' : 'hover:bg-[var(--bg-muted)]')}
                onMouseEnter={() => setActive(0)}
                onClick={() => void createFromQuery()}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)]"><Plus className="h-4 w-4" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">Criar tarefa “{draft.title}”</span>
                  <span className="block truncate text-xs text-[var(--text-muted)]">
                    {describeParsed(draft) || 'Hoje, prioridade média'} · sem sair da busca
                  </span>
                </span>
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              </button>
            </div>
          )}
          {!ready ? (
            <p className="px-4 py-6 text-sm text-[var(--text-muted)]">Carregando dados…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              {canCreate ? 'Nada encontrado — use a ação acima para criar a tarefa.' : `Nada encontrado para “${query}”.`}
            </p>
          ) : (
            GROUPS.map((group) => {
              const groupResults = results.filter((r) => r.group === group);
              if (groupResults.length === 0) return null;
              return (
                <div key={group} className="mb-1">
                  <p className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">{group}</p>
                  {groupResults.map((r) => {
                    flatIndex += 1;
                    const idx = flatIndex;
                    const isActive = idx === active;
                    return (
                      <button
                        key={`${r.group}:${r.id}`}
                        className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', isActive ? 'bg-[var(--accent-muted)]' : 'hover:bg-[var(--bg-muted)]')}
                        onMouseEnter={() => setActive(idx)}
                        onClick={() => go(r)}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{r.title}</p>
                          <p className="truncate text-xs text-[var(--text-muted)]">{r.subtitle}</p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
          </>
          )}
        </div>
      </div>
    </div>
  );
}
