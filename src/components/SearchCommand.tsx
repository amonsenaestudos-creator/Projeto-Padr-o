import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Database, Focus, Keyboard, LayoutGrid, Moon, Network, Palette, PanelRight, Plus, Search, Settings, SlidersHorizontal, Sparkles, Terminal, UserRound, X } from 'lucide-react';
import { useTaskStore } from '@/stores/taskStore';
import { useNoteStore } from '@/stores/noteStore';
import { useEventStore } from '@/stores/eventStore';
import { useAssignmentStore } from '@/stores/assignmentStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useHabitStore } from '@/stores/habitStore';
import { useProjectStore } from '@/stores/projectStore';
import { useRoutineStore } from '@/stores/routineStore';
import { globalSearch, type SearchGroup, type SearchResult } from '@/services/search';
import { listLibrary, type LibraryItem } from '@/services/library';
import {
  listJournal, listLeisure, listSkills, listTracks, listTransactions,
  type FinanceTx, type JournalEntry, type LearningTrack, type LeisureItem, type Skill,
} from '@/services/life';
import { cn, todayISO } from '@/utils/date';
import { addDaysISO } from '@/services/smartPlanner';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { describeParsed, parseTaskText } from '@/services/assistant';
import { MENU_ITEMS } from '@/config/navItems';

const GROUPS: SearchGroup[] = ['Tarefas', 'Projetos', 'Trabalhos', 'Compromissos', 'Disciplinas', 'Biblioteca', 'Anotações', 'Hábitos', 'Rotinas', 'Finanças', 'Desenvolvimento', 'Lazer', 'Diário'];

export function SearchCommand({ open, onClose }: { open: boolean; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(0);
  const [groupFilter, setGroupFilter] = useState<'all' | SearchGroup>('all');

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
  const [library, setLibrary] = useState<LibraryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    setGroupFilter('all');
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
      listLibrary().then(setLibrary),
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

  const trimmedQuery = query.trim();
  const commandMode = trimmedQuery.startsWith('>');
  const commandTerm = commandMode ? trimmedQuery.slice(1).trim().toLowerCase() : '';

  const results = useMemo(() => {
    if (!trimmedQuery || commandMode) return [];
    return globalSearch(query, { tasks, notes, events, assignments, subjects, habits, projects, routines, finance, tracks, skills, leisure, journal, library }, 6);
  }, [query, trimmedQuery, commandMode, tasks, notes, events, assignments, subjects, habits, projects, routines, finance, tracks, skills, leisure, journal, library]);

  const groupCounts = useMemo(() => {
    const counts = new Map<SearchGroup, number>();
    for (const result of results) counts.set(result.group, (counts.get(result.group) ?? 0) + 1);
    return counts;
  }, [results]);

  const visibleResults = useMemo(
    () => (groupFilter === 'all' ? results : results.filter((result) => result.group === groupFilter)),
    [results, groupFilter],
  );

  useEffect(() => { setActive(0); }, [query, groupFilter]);

  // Ação inteligente: qualquer frase vira tarefa, já com data/hora entendidas.
  const canCreate = !commandMode && trimmedQuery.length >= 3;

  // Comandos da Command Palette (aparecem com a busca vazia ou depois de “>”).
  const commands = [
    {
      id: 'quick', label: 'Nova tarefa', hint: 'Captura rápida (atalho N)', icon: Plus,
      run: () => window.dispatchEvent(new CustomEvent('quick-add:open')),
    },
    {
      id: 'assistant', label: 'Perguntar ao assistente', hint: 'Chat local que também age (atalho Ctrl+Shift+A)', icon: Sparkles,
      run: () => window.dispatchEvent(new CustomEvent('assistant:open')),
    },
    {
      id: 'central', label: 'Central de comando', hint: 'Ações rápidas, pulso do dia e atalhos de navegação', icon: LayoutGrid,
      run: () => window.dispatchEvent(new CustomEvent('command:open')),
    },
    {
      id: 'shortcuts', label: 'Atalhos de teclado', hint: 'Ver todos os atalhos (atalho ?)', icon: Keyboard,
      run: () => window.dispatchEvent(new CustomEvent('shortcuts:open')),
    },
    {
      id: 'focus', label: 'Modo foco', hint: 'Esconder a barra lateral e ampliar o conteúdo (atalho F)', icon: Focus,
      run: () => window.dispatchEvent(new CustomEvent('focus:toggle')),
    },
    {
      id: 'panel', label: 'Painel de trabalho', hint: 'Abrir ou fechar o painel lateral no desktop (atalho P)', icon: PanelRight,
      run: () => window.dispatchEvent(new CustomEvent('panel:toggle')),
    },
    {
      id: 'connections', label: 'Mapa de conexões', hint: 'Ver o grafo de anotações, Biblioteca e entidades', icon: Network,
      run: () => navigate('/anotacoes?view=connections'),
    },
    {
      id: 'terminal', label: 'Terminal retrô', hint: 'Easter egg: um terminal antigo que só lê os seus dados', icon: Terminal,
      run: () => window.dispatchEvent(new CustomEvent('terminal:open')),
    },
    {
      id: 'theme', label: 'Alternar tema', hint: 'Escuro ↔ claro', icon: Moon,
      run: () => {
        useAppStore.getState().toggleTheme();
        void useSettingsStore.getState().setSetting('theme', useAppStore.getState().theme);
      },
    },
    { id: 'myspace', label: 'Meu Espaço', hint: 'Perfil, metas e barra do celular', icon: UserRound, run: () => navigate('/meu-espaco') },
    { id: 'temas', label: 'Temas', hint: 'Galeria e editor visual', icon: Palette, run: () => navigate('/temas') },
    { id: 'personalizar', label: 'Personalizar', hint: 'Aparência, painel, perfis e assistente', icon: SlidersHorizontal, run: () => navigate('/personalizar') },
    { id: 'config', label: 'Configurações', hint: 'Preferências e backup', icon: Settings, run: () => navigate('/configuracoes') },
    { id: 'dados', label: 'Dados & IA', hint: 'Exportar, importar e backup', icon: Database, run: () => navigate('/dados') },
  ];
  const visibleCommands = commandMode
    ? commands.filter((command) => `${command.label} ${command.hint} ${command.id}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(commandTerm.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
    : commands;
  const draft = useMemo(() => (canCreate ? parseTaskText(query) : null), [canCreate, query]);
  const pageMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || commandMode) return [];
    return MENU_ITEMS
      .filter((item) => `${item.title} ${item.description} ${item.section}`.toLowerCase().includes(q))
      .slice(0, 5);
  }, [query, commandMode]);
  const pageStart = (canCreate ? 1 : 0) + visibleResults.length;
  const totalItems = visibleResults.length + pageMatches.length + (canCreate ? 1 : 0);
  const listLength = !trimmedQuery || commandMode ? visibleCommands.length : totalItems;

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

  const runCommand = (id: string) => {
    const command = commands.find((item) => item.id === id);
    if (!command) return;
    onClose();
    command.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (listLength === 0 ? 0 : Math.min(listLength - 1, i + 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && (!trimmedQuery || commandMode) && visibleCommands[active]) { e.preventDefault(); runCommand(visibleCommands[active]!.id); }
    else if (e.key === 'Enter' && canCreate && active === 0) { e.preventDefault(); void createFromQuery(); }
    else if (e.key === 'Enter' && visibleResults[active - (canCreate ? 1 : 0)]) { e.preventDefault(); go(visibleResults[active - (canCreate ? 1 : 0)]!); }
    else if (e.key === 'Enter' && pageMatches[active - pageStart]) {
      e.preventDefault();
      const page = pageMatches[active - pageStart]!;
      onClose();
      navigate(page.to);
    }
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
            placeholder="Buscar tarefas, projetos, matérias, anotações, biblioteca, gastos, trilhas…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label="Texto da busca"
          />
          <button className="icon-btn !h-8 !w-8" onClick={onClose} aria-label="Fechar busca"><X className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!trimmedQuery || commandMode ? (
            <div>
              <p className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">
                {commandMode ? `Comandos${commandTerm ? ` · “${trimmedQuery.slice(1).trim()}”` : ''}` : 'Ações rápidas'}
              </p>
              {commandMode && visibleCommands.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-[var(--text-muted)]">Nenhum comando com “{trimmedQuery.slice(1).trim()}”. Tente “foco”, “terminal” ou “atalhos”.</p>
              )}
              {visibleCommands.map((command, index) => (
                <button
                  key={command.id}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', active === index ? 'bg-[var(--accent-muted)]' : 'hover:bg-[var(--bg-muted)]')}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => runCommand(command.id)}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-muted)] text-[var(--accent)]">
                    <command.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{command.label}</span>
                    <span className="block truncate text-xs text-[var(--text-muted)]">{command.hint}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
                </button>
              ))}
              <p className="mt-2 border-t border-[var(--border)] px-3 pt-2.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
                Digite para buscar em todas as áreas. Comece com <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">&gt;</kbd> para rodar comandos, ou use{' '}
                <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">↑</kbd> <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">↓</kbd> e <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px]">Enter</kbd>.
              </p>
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
          {ready && results.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-2 pb-1 pt-1.5" role="group" aria-label="Filtrar resultados por categoria">
              <button
                type="button"
                className={cn('chip !min-h-7 !px-2.5 text-[11px]', groupFilter === 'all' && 'chip-active')}
                aria-pressed={groupFilter === 'all'}
                onClick={() => setGroupFilter('all')}
              >
                Tudo ({results.length})
              </button>
              {GROUPS.filter((group) => groupCounts.has(group)).map((group) => (
                <button
                  key={group}
                  type="button"
                  className={cn('chip !min-h-7 !px-2.5 text-[11px]', groupFilter === group && 'chip-active')}
                  aria-pressed={groupFilter === group}
                  onClick={() => setGroupFilter(group)}
                >
                  {group} ({groupCounts.get(group)})
                </button>
              ))}
            </div>
          )}
          {!ready ? (
            <p className="px-4 py-6 text-sm text-[var(--text-muted)]">Carregando dados…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              {canCreate ? 'Nada encontrado, use a ação acima para criar a tarefa.' : `Nada encontrado para “${query}”.`}
            </p>
          ) : visibleResults.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-[var(--text-muted)]">Nada em {groupFilter} para “{query}”.</p>
          ) : (
            GROUPS.map((group) => {
              const groupResults = visibleResults.filter((r) => r.group === group);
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
          {pageMatches.length > 0 && (
            <div className="mb-1 border-t border-[var(--border)] pt-1">
              <p className="px-3 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-soft)]">Ir para</p>
              {pageMatches.map((page, index) => {
                const idx = pageStart + index;
                return (
                  <button
                    key={`page:${page.to}`}
                    className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', idx === active ? 'bg-[var(--accent-muted)]' : 'hover:bg-[var(--bg-muted)]')}
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => { onClose(); navigate(page.to); }}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-muted)] text-[var(--accent)]">
                      <page.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{page.title}</span>
                      <span className="block truncate text-xs text-[var(--text-muted)]">{page.section} · {page.description}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
          </>
          )}
        </div>
      </div>
    </div>
  );
}
