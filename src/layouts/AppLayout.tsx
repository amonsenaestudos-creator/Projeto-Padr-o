import type { ReactElement } from 'react';
import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlarmClock, BarChart3, BookHeart, BookOpen, BriefcaseBusiness, CalendarClock, CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight,
  BookMarked, CircleHelp, ClipboardCheck, Code2, Database, Dumbbell, Eye, EyeOff, FileText, FolderKanban, Gamepad2, HeartPulse, History, Home, Inbox, ListChecks, Moon, Music2, Palette, Plug, Pencil, Plus, Scissors, Search, Settings, SlidersHorizontal, Sparkles, Sun, UserRound, Wallet,
} from 'lucide-react';
import { BottomNav } from '@/components/BottomNav';
import { SearchCommand } from '@/components/SearchCommand';
import { AssistantChat } from '@/components/AssistantChat';
import { QuickAddSheet } from '@/components/QuickAddSheet';
import { MobilePersonalizationMenu } from '@/components/MobilePersonalizationMenu';
import { ConnectionBadge, UpdateBanner } from '@/components/PwaStatus';
import { NotificationsBell } from '@/components/NotificationsBell';
import { AvatarMark } from '@/components/AvatarMark';
import { BrandLogo, BrandMark } from '@/components/ui';
import { cn } from '@/utils/date';
import { SkeletonList } from '@/components/ui';
import { parseHiddenNav, toggleHiddenNav } from '@/utils/menuPrefs';
import { useRecentPages } from '@/hooks/useRecentPages';
import { parseIdentity } from '@/services/identity';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';

type NavItem = { to: string; label: string; icon: typeof Home; end?: boolean; section: string; hint?: string };

const sections = ['Dia a dia', 'Vida', 'Estudos', 'Captura', 'Sistema', 'Seu espaço'] as const;

const navItems: NavItem[] = [
  { to: '/', label: 'Meu dia', icon: Home, end: true, section: 'Dia a dia', hint: 'Painel e foco atual' },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks, section: 'Dia a dia', hint: 'Pendências e prazos' },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays, section: 'Dia a dia', hint: 'Compromissos e eventos' },
  { to: '/planejamento', label: 'Planejamento', icon: CalendarRange, section: 'Dia a dia', hint: 'Rotinas, carga e plano do dia' },
  { to: '/bloqueios', label: 'Bloqueios fixos', icon: CalendarClock, section: 'Dia a dia', hint: 'Aulas, ônibus, igreja, descanso' },

  { to: '/habitos', label: 'Hábitos', icon: HeartPulse, section: 'Vida', hint: 'Consistência diária' },
  { to: '/treinos', label: 'Treinos', icon: Dumbbell, section: 'Vida', hint: 'Sessões e exercícios' },
  { to: '/diario', label: 'Diário', icon: BookHeart, section: 'Vida', hint: 'Como foi o dia' },
  { to: '/financas', label: 'Finanças', icon: Wallet, section: 'Vida', hint: 'Gastos, orçamento e metas' },
  { to: '/desenvolvimento', label: 'Desenvolvimento', icon: Code2, section: 'Vida', hint: 'Trilhas, habilidades e horas de estudo' },
  { to: '/lazer', label: 'Lazer', icon: Gamepad2, section: 'Vida', hint: 'Jogos, filmes, lugares e ideias' },
  { to: '/musica', label: 'Música', icon: Music2, section: 'Vida', hint: 'Playlists por contexto, só links' },
  { to: '/biblioteca', label: 'Biblioteca', icon: BookMarked, section: 'Vida', hint: 'PDFs, links, arquivos e etiquetas' },
  { to: '/projetos', label: 'Projetos', icon: FolderKanban, section: 'Vida', hint: 'Objetivos, etapas e tarefas' },
  { to: '/glowup', label: 'Glow Up', icon: Scissors, section: 'Vida', hint: 'Cabelo, pele e autocuidado' },

  { to: '/estudos', label: 'Estudos', icon: BookOpen, section: 'Estudos', hint: 'Notas por unidade e frequência' },
  { to: '/trabalhos', label: 'Trabalhos', icon: BriefcaseBusiness, section: 'Estudos', hint: 'Entregas e etapas' },

  { to: '/caixa', label: 'Caixa de entrada', icon: Inbox, section: 'Captura', hint: 'Capture agora, organize depois' },
  { to: '/anotacoes', label: 'Anotações', icon: FileText, section: 'Captura', hint: 'Ideias e resumos' },
  { to: '/revisao', label: 'Revisão', icon: ClipboardCheck, section: 'Captura', hint: 'Diária e semanal' },

  { to: '/relatorios', label: 'Relatórios', icon: BarChart3, section: 'Sistema', hint: 'Progresso real' },
  { to: '/historico', label: 'Histórico', icon: History, section: 'Sistema', hint: 'O que mudou' },
  { to: '/alarmes', label: 'Alarmes', icon: AlarmClock, section: 'Sistema', hint: 'Nativo no Android' },
  { to: '/dados', label: 'Dados & IA', icon: Database, section: 'Sistema', hint: 'Importar, exportar, backup' },
  { to: '/integracoes', label: 'Integrações', icon: Plug, section: 'Sistema', hint: 'Embeds, APIs públicas e importação' },
  { to: '/meu-espaco', label: 'Meu Espaço', icon: UserRound, section: 'Seu espaço', hint: 'Perfil, metas, atalhos e barra do celular' },
  { to: '/temas', label: 'Temas', icon: Palette, section: 'Seu espaço', hint: 'Galeria de temas e editor visual' },
  { to: '/personalizar', label: 'Personalizar', icon: SlidersHorizontal, section: 'Seu espaço', hint: 'Aparência, painéis, perfis e assistente' },
  { to: '/configuracoes', label: 'Configurações', icon: Settings, section: 'Seu espaço', hint: 'Preferências técnicas e dados' },
  { to: '/ajuda', label: 'Ajuda', icon: CircleHelp, section: 'Seu espaço', hint: 'Como usar cada módulo e FAQ' },
  { to: '/creditos', label: 'Créditos', icon: HeartPulse, section: 'Seu espaço', hint: 'Sobre o app e conquistas discretas' },
];

export function AppLayout() {
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const location = useLocation();
  const isDashboard = location.pathname === '/';
  const userName = useSettingsStore((s) => s.values.user_name || '');
  const workspaceName = useSettingsStore((s) => s.values.workspace_name || 'Central de Rotina');
  const identity = parseIdentity(useSettingsStore((s) => s.values));
  const hiddenRaw = useSettingsStore((s) => s.values.nav_hidden);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const hiddenNav = parseHiddenNav(hiddenRaw);
  const collapsedSections = parseHiddenNav(useSettingsStore((s) => s.values.nav_sections_collapsed));
  const { recent } = useRecentPages(location.pathname);
  const recentItems = recent
    .map((to) => navItems.find((item) => item.to === to))
    .filter((item): item is NavItem => Boolean(item) && !hiddenNav.includes(item!.to));
  const [customizing, setCustomizing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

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
      if (e.key.toLowerCase() === 'n' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setQuickOpen(true);
        return;
      }
      if (!typing && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // A Command Palette (Ctrl+K) também pode abrir a captura rápida.
  useEffect(() => {
    const openQuickAdd = () => setQuickOpen(true);
    window.addEventListener('quick-add:open', openQuickAdd);
    return () => window.removeEventListener('quick-add:open', openQuickAdd);
  }, []);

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
            'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--border)] bg-[color-mix(in_srgb,var(--bg-elev)_72%,transparent)] backdrop-blur-md transition-[width] duration-200 md:flex',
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
                      title={collapsed ? `${item.label} — ${item.hint}` : item.hint}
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
                <AvatarMark value={identity.avatar} size={36} />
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
                <AvatarMark value={identity.avatar} size={38} />
              </div>
            )}
          </div>
        </aside>

        {/* ------------------------------- Conteúdo ----------------------------- */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="safe-top sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-md">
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
                    <span className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elev)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] sm:inline-flex">
                      <CalendarDays className="h-3 w-3" aria-hidden="true" />
                      {dateShort}
                    </span>
                  </div>
                  <p className="hidden truncate text-xs text-[var(--text-muted)] md:block">{page.subtitle ?? capitalizeFirst(todayLabel)}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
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
                  onClick={() => window.dispatchEvent(new CustomEvent('assistant:open'))}
                  className="btn-secondary hidden !min-h-9 !px-3 text-xs lg:inline-flex"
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
                <ConnectionBadge className="hidden lg:inline-flex" />
                <Link
                  to={`/ajuda?de=${encodeURIComponent(location.pathname)}`}
                  className="hidden h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-muted)] transition-colors hover:text-[var(--text)] sm:flex"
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
      </div>
      <UpdateBanner />
      <BottomNav onQuickAdd={() => setQuickOpen(true)} />
      <AssistantChat />
      <SearchCommand open={searchOpen} onClose={() => setSearchOpen(false)} />
      <QuickAddSheet open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}

function pageMeta(pathname: string): { title: string; subtitle?: string } {
  const item = navItems.find((i) => i.to === pathname);
  if (item) return { title: item.label, subtitle: item.hint };
  const map: Record<string, { title: string; subtitle?: string }> = {
    '/menu': { title: 'Menu', subtitle: 'Todos os módulos em um só lugar' },
    '/caixa': { title: 'Caixa de entrada', subtitle: 'Capture agora, organize depois' },
    '/projetos': { title: 'Projetos', subtitle: 'Objetivos, etapas e tarefas' },
    '/revisao': { title: 'Revisão', subtitle: 'Diária e semanal' },
    '/historico': { title: 'Histórico', subtitle: 'O que mudou' },
    '/glowup': { title: 'Glow Up', subtitle: 'Cabelo, pele e autocuidado' },
    '/bloqueios': { title: 'Bloqueios fixos', subtitle: 'Aulas, ônibus, igreja, descanso' },
  };
  return map[pathname] ?? { title: 'Central de Rotina', subtitle: 'Organização pessoal' };
}

function capitalizeFirst(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

