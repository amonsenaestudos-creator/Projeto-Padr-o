import type { FormEvent, ReactElement } from 'react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlarmClock, BarChart3, BookHeart, BookOpen, BriefcaseBusiness, CalendarClock, CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight,
  BookMarked, CircleHelp, ClipboardCheck, Code2, Command, Database, Dumbbell, Eye, EyeOff, FileText, Focus, FolderKanban, Gamepad2, HeartPulse, History, Home, Inbox, Keyboard, LayoutGrid, ListChecks, Minimize2, Moon, Music2, Palette, PanelRight, Plug, Pencil, Plus, Scissors, Search, Settings, SlidersHorizontal, Sparkles, Sun, UserRound, Wallet,
} from 'lucide-react';
import { MENU_ITEMS } from '@/config/navItems';
import { BottomNav } from '@/components/BottomNav';
// Busca, captura rápida e assistente só carregam quando o usuário abre.
const SearchCommand = lazy(() => import('@/components/SearchCommand').then((m) => ({ default: m.SearchCommand })));
const AssistantChat = lazy(() => import('@/components/AssistantChat').then((m) => ({ default: m.AssistantChat })));
const QuickAddSheet = lazy(() => import('@/components/QuickAddSheet').then((m) => ({ default: m.QuickAddSheet })));
const ShortcutsDialog = lazy(() => import('@/components/ShortcutsDialog').then((m) => ({ default: m.ShortcutsDialog })));
const RetroTerminal = lazy(() => import('@/components/RetroTerminal').then((m) => ({ default: m.RetroTerminal })));
const CommandCenter = lazy(() => import('@/components/CommandCenter').then((m) => ({ default: m.CommandCenter })));
// Painel de trabalho (Workspace desktop): só é baixado/montado quando aberto em tela larga.
const WorkspacePanel = lazy(() => import('@/components/WorkspacePanel').then((m) => ({ default: m.WorkspacePanel })));
import { isKonamiSequence, pushKeyBuffer, resolveGotoSequence } from '@/services/shortcuts';
import { MobilePersonalizationMenu } from '@/components/MobilePersonalizationMenu';
import { ConnectionBadge, UpdateBanner } from '@/components/PwaStatus';
import { NotificationsBell } from '@/components/NotificationsBell';
import { UserAvatar } from '@/components/UserAvatar';
import { BrandLogo, BrandMark } from '@/components/ui';
import { cn } from '@/utils/date';
import { SkeletonList } from '@/components/ui';
import { parseHiddenNav, toggleHiddenNav } from '@/utils/menuPrefs';
import { useRecentPages } from '@/hooks/useRecentPages';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { parseIdentity } from '@/services/identity';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { WORKSPACE_PANEL_KEY, isWorkspacePanelOpen, nextWorkspacePanelValue } from '@/services/workspace';

type NavItem = { to: string; label: string; icon: typeof Home; end?: boolean; section: string; hint?: string };

const sections = ['Dia a dia', 'Vida', 'Estudos', 'Captura', 'Sistema', 'Seu espaço'] as const;

// A navegação vem da mesma lista do menu e da paleta (src/config/navItems.ts).
const navItems: NavItem[] = MENU_ITEMS.map((item) => ({
  to: item.to,
  label: item.title,
  icon: item.icon,
  section: item.section,
  hint: item.description,
  end: item.to === '/',
}));

export function AppLayout() {
  const navigate = useNavigate();
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const location = useLocation();
  const isDashboard = location.pathname === '/';
  const identity = parseIdentity(useSettingsStore((s) => s.values));
  const userName = identity.name;
  const customWorkspace = identity.workspaceName && !/^(ritmo|central de rotina)$/i.test(identity.workspaceName)
    ? identity.workspaceName
    : '';
  const workspaceName = customWorkspace || 'ORBE';
  const hiddenRaw = useSettingsStore((s) => s.values.nav_hidden);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const workspacePanelRaw = useSettingsStore((s) => s.values[WORKSPACE_PANEL_KEY]);
  const workspacePanelOpen = isWorkspacePanelOpen(workspacePanelRaw);
  // O painel só é montado (e baixado) em telas largas; no celular o app fica leve.
  const isWideScreen = useMediaQuery('(min-width: 1280px)');
  // Lê o valor atual direto da loja para funcionar também dentro de listeners antigos.
  const toggleWorkspacePanel = () => {
    const store = useSettingsStore.getState();
    void store.setSetting(WORKSPACE_PANEL_KEY, nextWorkspacePanelValue(store.values[WORKSPACE_PANEL_KEY]));
  };
  const closeWorkspacePanel = () => {
    void useSettingsStore.getState().setSetting(WORKSPACE_PANEL_KEY, '0');
  };
  const hiddenNav = parseHiddenNav(hiddenRaw);
  const collapsedSections = parseHiddenNav(useSettingsStore((s) => s.values.nav_sections_collapsed));
  const { recent } = useRecentPages(location.pathname);
  const recentItems = recent
    .map((to) => navItems.find((item) => item.to === to))
    .filter((item): item is NavItem => Boolean(item) && !hiddenNav.includes(item!.to));
  const [customizing, setCustomizing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [assistantAsk, setAssistantAsk] = useState<{ text: string; seq: number } | null>(null);
  const [omni, setOmni] = useState('');
  const [focusMode, setFocusMode] = useState<boolean>(() => {
    try { return localStorage.getItem('orbe_focus_mode') === '1'; } catch { return false; }
  });
  const keyBufferRef = useRef<string[]>([]);

  // Modo foco (desktop): esconde a barra lateral e dá mais espaço à página.
  useEffect(() => {
    document.documentElement.classList.toggle('focus-mode', focusMode);
    try { localStorage.setItem('orbe_focus_mode', focusMode ? '1' : '0'); } catch { /* localStorage indisponível */ }
  }, [focusMode]);
  useEffect(() => () => { document.documentElement.classList.remove('focus-mode'); }, []);

  const toggleSection = (section: string) => {
    const next = collapsedSections.includes(section) ? collapsedSections.filter((s) => s !== section) : [...collapsedSections, section];
    void setSetting('nav_sections_collapsed', JSON.stringify(next));
  };

  const toggleNav = (to: string) => {
    void setSetting('nav_hidden', JSON.stringify(toggleHiddenNav(hiddenNav, to)));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('assistant:open'));
        return;
      }
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        keyBufferRef.current = pushKeyBuffer(keyBufferRef.current, e.key);
        // Código Konami: um terminal antigo ainda mora por aqui.
        if (isKonamiSequence(keyBufferRef.current)) {
          keyBufferRef.current = [];
          setTerminalOpen(true);
          return;
        }
        // “G” + tecla pula direto para uma área (precisa vir antes das teclas soltas).
        const goto = resolveGotoSequence(keyBufferRef.current);
        if (goto) {
          keyBufferRef.current = [];
          navigate(goto);
          return;
        }
        if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          keyBufferRef.current = [];
          setQuickOpen(true);
          return;
        }
        if (e.key === '/') {
          e.preventDefault();
          keyBufferRef.current = [];
          setSearchOpen(true);
          return;
        }
        if (e.key === '?') {
          e.preventDefault();
          keyBufferRef.current = [];
          setShortcutsOpen(true);
          return;
        }
        if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          keyBufferRef.current = [];
          setFocusMode((v) => !v);
          return;
        }
        if (e.key.toLowerCase() === 'p') {
          e.preventDefault();
          keyBufferRef.current = [];
          toggleWorkspacePanel();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  // O assistente é carregado sob demanda, mas abre já no primeiro clique.
  useEffect(() => {
    const openAssistant = () => setAssistantOpen(true);
    window.addEventListener('assistant:open', openAssistant);
    return () => window.removeEventListener('assistant:open', openAssistant);
  }, []);

  // A Command Palette (Ctrl+K) também pode abrir a captura rápida.
  useEffect(() => {
    const openQuickAdd = () => setQuickOpen(true);
    window.addEventListener('quick-add:open', openQuickAdd);
    return () => window.removeEventListener('quick-add:open', openQuickAdd);
  }, []);

  // Eventos usados pela paleta de comandos, terminal retrô, 404 e central de comando.
  useEffect(() => {
    const openShortcuts = () => setShortcutsOpen(true);
    const openTerminal = () => { keyBufferRef.current = []; setTerminalOpen(true); };
    const toggleFocus = () => setFocusMode((v) => !v);
    const setFocus = (event: Event) => setFocusMode(Boolean((event as CustomEvent<boolean>).detail));
    const openSearch = () => setSearchOpen(true);
    const openCommand = () => setCommandOpen(true);
    const askAssistant = (event: Event) => {
      const text = typeof (event as CustomEvent<unknown>).detail === 'string' ? String((event as CustomEvent<string>).detail) : '';
      if (!text.trim()) { setAssistantOpen(true); return; }
      setAssistantAsk({ text, seq: Date.now() });
      setAssistantOpen(true);
    };
    window.addEventListener('shortcuts:open', openShortcuts);
    window.addEventListener('terminal:open', openTerminal);
    window.addEventListener('focus:toggle', toggleFocus);
    window.addEventListener('focus:set', setFocus);
    window.addEventListener('search:open', openSearch);
    window.addEventListener('command:open', openCommand);
    window.addEventListener('assistant:ask', askAssistant);
    window.addEventListener('panel:toggle', toggleWorkspacePanel);
    return () => {
      window.removeEventListener('shortcuts:open', openShortcuts);
      window.removeEventListener('terminal:open', openTerminal);
      window.removeEventListener('focus:toggle', toggleFocus);
      window.removeEventListener('focus:set', setFocus);
      window.removeEventListener('search:open', openSearch);
      window.removeEventListener('command:open', openCommand);
      window.removeEventListener('assistant:ask', askAssistant);
      window.removeEventListener('panel:toggle', toggleWorkspacePanel);
    };
  }, []);

  const submitOmni = (event: FormEvent) => {
    event.preventDefault();
    const text = omni.trim();
    if (!text) return;
    setOmni('');
    setAssistantAsk({ text, seq: Date.now() });
    setAssistantOpen(true);
  };

  const page = pageMeta(location.pathname);

  useEffect(() => {
    document.title = `${page.title} · ${workspaceName}`;
  }, [page.title, workspaceName]);
  const today = new Date();
  const todayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(today);
  const dateShort = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(today).replace('.', '');

  return (
    <div className="app-shell min-h-screen text-[var(--text)]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-[var(--bg-elev)] focus:px-4 focus:py-2 focus:text-sm focus:shadow-lg"
      >
        Pular para o conteúdo
      </a>
      <div className="flex min-h-screen w-full">
        {/* ------------------------------- Sidebar ------------------------------ */}
        <aside
          className={cn(
            'app-sidebar sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-elev)] transition-[width] duration-200 md:flex',
            collapsed ? 'w-[84px]' : 'w-[272px] xl:w-[288px]',
          )}
        >
          <div className={cn('flex h-[72px] items-center border-b border-[var(--border)]', collapsed ? 'justify-center px-2' : 'justify-between px-5')}>
            {collapsed ? (
              <BrandMark size="md" />
            ) : (
              <BrandLogo
                name={workspaceName}
                subtitle={identity.tagline || (identity.name ? `Espaço de ${identity.name.split(/\s+/)[0]}` : 'Organização pessoal')}
              />
            )}
            {!collapsed && (
              <button
                className="icon-btn hidden !h-9 !w-9 !rounded-[10px] lg:inline-flex"
                onClick={toggleSidebar}
                aria-label="Recolher menu lateral"
                title="Recolher menu (mais espaço para o conteúdo)"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
          </div>

          <nav aria-label="Navegação lateral" className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-4">
            {collapsed && (
              <button className="icon-btn mx-auto flex !h-10 !w-10" onClick={toggleSidebar} aria-label="Expandir menu lateral" title="Expandir menu">
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            {!collapsed && recentItems.length > 0 && !customizing && (
              <div>
                <p className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Recentes</p>
                <div className="space-y-0.5">
                  {recentItems.map((item) => (
                    <NavLink
                      key={`recent-${item.to}`}
                      to={item.to}
                      end={item.end}
                      title={item.hint}
                      className={({ isActive }) => cn('nav-item', isActive && 'nav-item-active')}
                    >
                      <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            )}
            {sections.map((section) => {
              const sectionItems = navItems.filter((i) => i.section === section && (customizing || !hiddenNav.includes(i.to)));
              if (sectionItems.length === 0) return null;
              const isCollapsed = !customizing && collapsedSections.includes(section);
              return (
              <div key={section}>
                {!collapsed && (customizing ? (
                  <p className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">{section}</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleSection(section)}
                    aria-expanded={!isCollapsed}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 pb-2 pt-0.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)] transition-colors hover:text-[var(--text)]"
                    title={isCollapsed ? `Mostrar ${section}` : `Recolher ${section}`}
                  >
                    <span>{section}</span>
                    <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-200', isCollapsed && '-rotate-90')} aria-hidden="true" />
                  </button>
                ))}
                {!isCollapsed && (
                <div className="space-y-0.5">
                  {sectionItems.map((item) => customizing ? (
                    <button
                      key={item.to}
                      type="button"
                      onClick={() => toggleNav(item.to)}
                      className={cn('nav-item w-full text-left', !collapsed && 'justify-between', collapsed && 'justify-center px-0', hiddenNav.includes(item.to) && 'opacity-50')}
                      aria-pressed={!hiddenNav.includes(item.to)}
                      title={hiddenNav.includes(item.to) ? `Mostrar ${item.label}` : `Ocultar ${item.label}`}
                    >
                      <span className={cn('flex min-w-0 items-center gap-3', collapsed && 'justify-center')}>
                        <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && (hiddenNav.includes(item.to) ? <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />)}
                    </button>
                  ) : (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={collapsed ? `${item.label}, ${item.hint}` : item.hint}
                      className={({ isActive }) => cn('nav-item', isActive && 'nav-item-active', collapsed && 'justify-center px-0')}
                    >
                      <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  ))}
                </div>
                )}
              </div>
              );
            })}
          </nav>

          {!collapsed && (
            <div className="border-t border-[var(--border)] px-3 pt-3">
              <button
                type="button"
                onClick={() => setCustomizing((v) => !v)}
                className={cn('flex w-full items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-xs font-medium transition-colors', customizing ? 'bg-[var(--accent-muted)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text)]')}
              >
                <span className="flex items-center gap-2">
                  {customizing ? <Eye className="h-4 w-4" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
                  {customizing ? 'Clique para mostrar ou ocultar' : 'Personalizar menu'}
                </span>
                {customizing && <span className="text-[11px] font-semibold">Concluir</span>}
              </button>
            </div>
          )}

          <div className="border-t border-[var(--border)] p-3">
            {!collapsed ? (
              <div className="flex items-center gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--bg-muted)] p-3">
                <UserAvatar size={36} alt="" />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{userName || 'Seu espaço'}</p>
                  <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--ok)]" aria-hidden="true" />
                    Dados locais neste aparelho
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex justify-center">
                <UserAvatar size={38} alt="" />
              </div>
            )}
          </div>
        </aside>

        {/* ------------------------------- Conteúdo ----------------------------- */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="app-topbar safe-top sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]">
            <div className="flex min-h-[60px] items-center justify-between gap-3 px-4 md:min-h-[72px] md:px-7 lg:px-9">
              <div className="flex min-w-0 items-center gap-3">
                <div className="md:hidden">
                  <BrandLogo size="sm" showText={false} />
                </div>
                {/* No celular o título já aparece no topo de cada página (h1):
                    repetir na barra gastaria altura sem informação nova. */}
                <div className={cn('hidden min-w-0 md:block')}>
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[15px] font-semibold tracking-[-0.01em] md:text-[16px]">{page.title}</p>
                    <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg-elev)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] lg:inline-flex">
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                      {dateShort}
                    </span>
                  </div>
                  <p className="hidden truncate text-xs text-[var(--text-muted)] md:block">{page.subtitle ?? capitalizeFirst(todayLabel)}</p>
                </div>
              </div>

              <form onSubmit={submitOmni} className="omni-bar ml-2 hidden min-w-0 flex-1 lg:flex" role="search" aria-label="Barra de comando do ORBE">
                <Command className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <input
                  value={omni}
                  onChange={(e) => setOmni(e.target.value)}
                  className="omni-input"
                  placeholder="Pergunte ao ORBE ou peça uma ação…"
                  aria-label="Pergunte ao ORBE ou peça uma ação"
                  autoComplete="off"
                  spellCheck={false}
                />
                <kbd className="omni-kbd">Enter</kbd>
              </form>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => setQuickOpen(true)}
                  className="btn-primary hidden !min-h-9 !px-3 text-xs md:inline-flex"
                  aria-label="Captura rápida"
                  title="Captura rápida (N)"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Nova</span>
                </button>
                <button
                  onClick={() => setCommandOpen(true)}
                  className="btn-secondary hidden !min-h-9 !px-3 text-xs xl:inline-flex"
                  aria-label="Abrir o modo computador"
                  title="Modo computador: espaços, dia, tarefas, compromissos e atalhos"
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                  Computador
                </button>
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent('assistant:open'))}
                  className="btn-secondary focus-hide hidden !min-h-9 !px-3 text-xs 2xl:inline-flex"
                  aria-label="Perguntar ao assistente"
                  title="Perguntar ao assistente"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Perguntar
                </button>
                <button
                  onClick={() => setSearchOpen(true)}
                  className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] px-2.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text)] sm:px-3"
                  aria-label="Buscar em todo o aplicativo"
                  title="Buscar (Ctrl+K)"
                >
                  <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span className="hidden text-xs font-medium lg:inline">Buscar</span>
                  <kbd className="hidden rounded border border-[var(--border)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold lg:inline">Ctrl K</kbd>
                </button>
                <button
                  onClick={toggleWorkspacePanel}
                  className={cn(
                    'hidden h-10 items-center gap-2 rounded-xl border bg-[var(--bg-elev)] px-3 text-xs font-medium transition-colors xl:inline-flex',
                    workspacePanelOpen
                      ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[var(--accent-muted)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]',
                  )}
                  aria-label={workspacePanelOpen ? 'Fechar painel de trabalho' : 'Abrir painel de trabalho'}
                  aria-pressed={workspacePanelOpen}
                  title={workspacePanelOpen ? 'Fechar painel de trabalho (P)' : 'Abrir painel de trabalho (P)'}
                >
                  <PanelRight className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span className="hidden 2xl:inline">Painel</span>
                </button>
                <button
                  onClick={() => setFocusMode((v) => !v)}
                  className={cn(
                    'hidden h-10 w-10 items-center justify-center rounded-xl border bg-[var(--bg-elev)] transition-colors lg:inline-flex',
                    focusMode
                      ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[var(--accent-muted)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]',
                  )}
                  aria-label={focusMode ? 'Sair do modo foco' : 'Entrar no modo foco'}
                  aria-pressed={focusMode}
                  title={focusMode ? 'Sair do modo foco (F)' : 'Modo foco: esconde a barra lateral (F)'}
                >
                  {focusMode ? <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" /> : <Focus className="h-[18px] w-[18px]" aria-hidden="true" />}
                </button>
                <button
                  onClick={() => setShortcutsOpen(true)}
                  className="focus-hide hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] transition-colors hover:text-[var(--text)] xl:inline-flex"
                  aria-label="Atalhos de teclado"
                  title="Atalhos de teclado (?)"
                >
                  <Keyboard className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
                <ConnectionBadge className="focus-hide hidden sm:inline-flex lg:inline-flex" />
                <Link
                  to={`/ajuda?de=${encodeURIComponent(location.pathname)}`}
                  className="focus-hide hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] transition-colors hover:text-[var(--text)] sm:flex"
                  aria-label="Ajuda desta tela"
                  title="Ajuda desta tela"
                >
                  <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
                </Link>
                <NotificationsBell />
                <MobilePersonalizationMenu />
                <button
                  onClick={toggleTheme}
                  className="icon-btn"
                  aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
                  title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
                >
                  {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
                </button>
              </div>
            </div>
          </header>

          <main id="conteudo" className="flex-1 px-4 pb-[140px] pt-4 md:px-7 md:pb-10 md:pt-7 lg:px-9">
            <div key={location.pathname} className="fade-up mx-auto w-full max-w-[1640px]">
              <Suspense
                fallback={(
                  <div className="space-y-3" role="status" aria-label="Carregando módulo">
                    <div className="h-7 w-40 rounded-[10px] bg-[var(--bg-muted)]" />
                    <SkeletonList rows={3} />
                  </div>
                )}
              >
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>

        {/* --------------------- Painel de trabalho (desktop) ------------------- */}
        {workspacePanelOpen && isWideScreen && (
          <Suspense fallback={null}>
            <WorkspacePanel onClose={closeWorkspacePanel} />
          </Suspense>
        )}
      </div>
      <UpdateBanner />
      <BottomNav onQuickAdd={() => setQuickOpen(true)} />
      <Suspense fallback={null}>
        {assistantOpen && (
          <AssistantChat
            initialOpen
            ask={assistantAsk}
            onAskHandled={() => setAssistantAsk(null)}
          />
        )}
        {searchOpen && <SearchCommand open onClose={() => setSearchOpen(false)} />}
        {quickOpen && <QuickAddSheet open onClose={() => setQuickOpen(false)} />}
        <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        <RetroTerminal open={terminalOpen} onClose={() => setTerminalOpen(false)} />
        <CommandCenter open={commandOpen} onClose={() => setCommandOpen(false)} />
      </Suspense>
    </div>
  );
}

function pageMeta(pathname: string): { title: string; subtitle?: string } {
  const item = navItems.find((i) => i.to === pathname);
  if (item) return { title: item.label, subtitle: item.hint };
  const map: Record<string, { title: string; subtitle?: string }> = {
    '/boas-vindas': { title: 'Boas-vindas', subtitle: 'Primeiros passos no ORBE' },
    '/treino': { title: 'Modo de treino', subtitle: 'Sessão em andamento, séries e descanso' },
    '/menu': { title: 'Menu', subtitle: 'Todos os módulos em um só lugar' },
    '/caixa': { title: 'Caixa de entrada', subtitle: 'Capture agora, organize depois' },
    '/projetos': { title: 'Projetos', subtitle: 'Objetivos, etapas e tarefas' },
    '/revisao': { title: 'Revisão', subtitle: 'Diária e semanal' },
    '/historico': { title: 'Histórico', subtitle: 'O que mudou' },
    '/autocuidado': { title: 'Autocuidado', subtitle: 'Glow Up, guarda-roupa, corpo e compras' },
  '/glowup': { title: 'Autocuidado', subtitle: 'Cabelo, pele e autocuidado' },
    '/bloqueios': { title: 'Bloqueios fixos', subtitle: 'Aulas, ônibus, igreja, descanso' },
  };
  return map[pathname] ?? { title: 'Página não encontrada', subtitle: 'Essa página saiu do ORBE — use a busca ou volte ao início.' };
}

function capitalizeFirst(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

