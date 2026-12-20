import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Eye, EyeOff, Search } from 'lucide-react';
import { MENU_ITEMS, MENU_SECTIONS } from '@/config/navItems';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseHiddenNav, toggleHiddenNav } from '@/utils/menuPrefs';
import { cn } from '@/utils/date';
import { PageHeader } from '@/components/ui';
import { useRecentPages } from '@/hooks/useRecentPages';

export function MenuPage() {
  const hiddenRaw = useSettingsStore((s) => s.values.nav_hidden);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const location = useLocation();
  const hidden = parseHiddenNav(hiddenRaw);
  const [query, setQuery] = useState('');
  const { recent } = useRecentPages(location.pathname);
  const recentItems = recent
    .map((to) => MENU_ITEMS.find((item) => item.to === to))
    .filter((item): item is (typeof MENU_ITEMS)[number] => Boolean(item));

  const toggle = (to: string) => {
    void setSetting('nav_hidden', JSON.stringify(toggleHiddenNav(hidden, to)));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MENU_ITEMS;
    return MENU_ITEMS.filter((i) => `${i.title} ${i.description} ${i.section}`.toLowerCase().includes(q));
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

      {MENU_SECTIONS.map((section) => {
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
