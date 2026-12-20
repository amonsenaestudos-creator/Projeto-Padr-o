import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlarmClock, BarChart3, BookHeart, BookOpen, BriefcaseBusiness, CalendarClock, CalendarDays, CalendarRange, ChevronRight, ClipboardCheck,
  BookMarked, CircleHelp, Code2, Database, Dumbbell, Eye, EyeOff, FileText, FolderKanban, Gamepad2, HeartPulse, History, Home, Inbox, ListChecks, Music2, Palette, Plug, Scissors, Search,
  Settings, SlidersHorizontal, UserRound, Wallet,
} from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseHiddenNav, toggleHiddenNav } from '@/utils/menuPrefs';
import { cn } from '@/utils/date';
import { PageHeader } from '@/components/ui';
import { useRecentPages } from '@/hooks/useRecentPages';

const SECTIONS = ['Dia a dia', 'Vida', 'Estudos', 'Captura', 'Sistema', 'Seu espaço'] as const;

const items = [
  { to: '/', title: 'Meu dia', description: 'Painel com foco atual, atenção e visão do dia.', icon: Home, section: 'Dia a dia' },
  { to: '/tarefas', title: 'Tarefas', description: 'Pendências, prazos, prioridades e subtarefas.', icon: ListChecks, section: 'Dia a dia' },
  { to: '/agenda', title: 'Agenda', description: 'Aulas, provas, compromissos e eventos.', icon: CalendarDays, section: 'Dia a dia' },
  { to: '/planejamento', title: 'Planejamento', description: 'Rotinas por dia da semana, carga e plano do dia.', icon: CalendarRange, section: 'Dia a dia' },
  { to: '/bloqueios', title: 'Bloqueios fixos', description: 'Aulas, ônibus, igreja, descanso e indisponibilidade.', icon: CalendarClock, section: 'Dia a dia' },

  { to: '/habitos', title: 'Hábitos', description: 'Consistência diária sem pressão.', icon: HeartPulse, section: 'Vida' },
  { to: '/treinos', title: 'Treinos', description: 'Fichas de exercícios e sessões registradas.', icon: Dumbbell, section: 'Vida' },
  { to: '/diario', title: 'Diário', description: 'Como foi o dia, humor e energia.', icon: BookHeart, section: 'Vida' },
  { to: '/financas', title: 'Finanças', description: 'Receitas, gastos, orçamento e metas.', icon: Wallet, section: 'Vida' },
  { to: '/desenvolvimento', title: 'Desenvolvimento', description: 'Trilhas de aprendizado, habilidades e horas de estudo.', icon: Code2, section: 'Vida' },
  { to: '/lazer', title: 'Lazer', description: 'Jogos, filmes, lugares e o que fazer quando estiver livre.', icon: Gamepad2, section: 'Vida' },
  { to: '/musica', title: 'Música', description: 'Playlists por contexto com links; o som abre no player oficial.', icon: Music2, section: 'Vida' },
  { to: '/biblioteca', title: 'Biblioteca', description: 'PDFs, imagens, links e anotações com pastas, etiquetas e vínculos.', icon: BookMarked, section: 'Vida' },
  { to: '/projetos', title: 'Projetos', description: 'Objetivos com etapas, prazos e tarefas ligadas.', icon: FolderKanban, section: 'Vida' },
  { to: '/glowup', title: 'Glow Up', description: 'Cortes de cabelo, pele e autocuidado.', icon: Scissors, section: 'Vida' },

  { to: '/estudos', title: 'Estudos', description: 'Disciplinas, notas por unidade (SUAP) e frequência.', icon: BookOpen, section: 'Estudos' },
  { to: '/trabalhos', title: 'Trabalhos', description: 'Entregas, etapas e prazos acadêmicos.', icon: BriefcaseBusiness, section: 'Estudos' },

  { to: '/caixa', title: 'Caixa de entrada', description: 'Capture ideias e organize depois.', icon: Inbox, section: 'Captura' },
  { to: '/anotacoes', title: 'Anotações', description: 'Ideias, resumos e registros rápidos.', icon: FileText, section: 'Captura' },
  { to: '/revisao', title: 'Revisão', description: 'Fechamento do dia e planejamento da semana.', icon: ClipboardCheck, section: 'Captura' },

  { to: '/relatorios', title: 'Relatórios', description: 'Leitura clara do seu progresso em 7, 30 ou 90 dias.', icon: BarChart3, section: 'Sistema' },
  { to: '/historico', title: 'Histórico', description: 'Ações importantes e mudanças registradas.', icon: History, section: 'Sistema' },
  { to: '/alarmes', title: 'Alarmes', description: 'Alarmes nativos do Android.', icon: AlarmClock, section: 'Sistema' },
  { to: '/dados', title: 'Dados & IA', description: 'Exportar, importar do ChatGPT e backup completo.', icon: Database, section: 'Sistema' },
  { to: '/integracoes', title: 'Integrações', description: 'Embeds oficiais, APIs públicas e importação de arquivos — sem OAuth fingido.', icon: Plug, section: 'Sistema' },
  { to: '/meu-espaco', title: 'Meu Espaço', description: 'Seu perfil, metas, atalhos, estatísticas e a barra do celular.', icon: UserRound, section: 'Seu espaço' },
  { to: '/configuracoes', title: 'Configurações', description: 'Tema, preferências e backup local.', icon: Settings, section: 'Seu espaço' },
  { to: '/ajuda', title: 'Ajuda', description: 'Como usar cada módulo, perguntas frequentes e glossário.', icon: CircleHelp, section: 'Seu espaço' },
  { to: '/temas', title: 'Temas', description: 'Galeria de temas, favoritos e editor visual.', icon: Palette, section: 'Seu espaço' },
  { to: '/personalizar', title: 'Personalizar', description: 'Aparência, painéis, perfis, assistente e notificações.', icon: SlidersHorizontal, section: 'Seu espaço' },
];

export function MenuPage() {
  const hiddenRaw = useSettingsStore((s) => s.values.nav_hidden);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const location = useLocation();
  const hidden = parseHiddenNav(hiddenRaw);
  const [query, setQuery] = useState('');
  const { recent } = useRecentPages(location.pathname);
  const recentItems = recent
    .map((to) => items.find((item) => item.to === to))
    .filter((item): item is (typeof items)[number] => Boolean(item));

  const toggle = (to: string) => {
    void setSetting('nav_hidden', JSON.stringify(toggleHiddenNav(hidden, to)));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => `${i.title} ${i.description} ${i.section}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Navegação"
        title="Menu"
        description="Todos os módulos organizados por área. Use o olho para ocultar do menu lateral o que você não usa agora — nada é apagado e você pode mostrar de novo quando quiser."
      />

      {recentItems.length > 0 && !query && (
        <section aria-label="Módulos recentes" className="space-y-2">
          <h2 className="section-title">Continuar de onde parou</h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {recentItems.map((item) => (
              <Link key={`recent-${item.to}`} to={item.to} className="card-interactive flex items-center gap-2.5 px-3 py-2.5 text-[13px] font-medium">
                <item.icon className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.9} aria-hidden="true" />
                <span className="truncate">{item.title}</span>
                <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" aria-hidden="true" />
        <input
          className="input !pl-10"
          placeholder="Buscar módulo (ex.: finanças, diário, notas…)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Buscar módulo"
        />
      </div>

      {hidden.length > 0 && (
        <button className="btn-secondary !min-h-9 text-xs" onClick={() => void setSetting('nav_hidden', '[]')}>
          Mostrar todos os módulos ({hidden.length} oculto{hidden.length > 1 ? 's' : ''})
        </button>
      )}

      {filtered.length === 0 && (
        <div className="empty-state">
          <Search className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">Nenhum módulo encontrado</p>
          <p className="text-sm text-[var(--text-muted)]">Tente outra palavra, como “notas”, “gastos” ou “treino”.</p>
        </div>
      )}

      {SECTIONS.map((section) => {
        const sectionItems = filtered.filter((i) => i.section === section);
        if (sectionItems.length === 0) return null;
        return (
          <section key={section} className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="section-title">{section}</h2>
              <span className="text-[11px] text-[var(--text-soft)]">{sectionItems.length}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {sectionItems.map((item) => {
                const isHidden = hidden.includes(item.to);
                return (
                  <div key={item.to} className={cn('relative', isHidden && 'opacity-55')}>
                    <Link to={item.to} className="card-interactive group flex items-start gap-3.5 p-4 pr-12">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] text-[var(--text-muted)] transition-colors group-hover:border-[color-mix(in_srgb,var(--accent)_30%,transparent)] group-hover:bg-[var(--accent-muted)] group-hover:text-[var(--accent)]">
                        <item.icon className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-[var(--text)]">{item.title}</p>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-soft)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" aria-hidden="true" />
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-[var(--text-muted)]">{item.description}</p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggle(item.to)}
                      className="icon-btn absolute right-3 top-3 !h-8 !w-8"
                      aria-label={isHidden ? `Mostrar ${item.title} no menu` : `Ocultar ${item.title} do menu`}
                      title={isHidden ? 'Mostrar no menu' : 'Ocultar do menu'}
                    >
                      {isHidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
