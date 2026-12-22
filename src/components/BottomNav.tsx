import { NavLink } from 'react-router-dom';
import { Home, Menu, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { MENU_ITEMS } from '@/config/navItems';
import { useSettingsStore } from '@/stores/settingsStore';
import { MOBILE_NAV_KEY, parseMobileNav } from '@/services/mobileNav';
import { cn } from '@/utils/date';

/**
 * Rótulo e ícone de cada atalho vêm da navegação principal (`MENU_ITEMS`).
 *
 * Antes existia um mapa só com alguns módulos: escolher Música ou Biblioteca
 * na barra inferior mostrava o caminho cru ("/musica") e o ícone de Início.
 */
const META = new Map<string, { label: string; icon: LucideIcon }>([
  ...MENU_ITEMS.map((item) => [item.to, { label: item.title, icon: item.icon }] as const),
  ['/menu', { label: 'Menu', icon: Menu }],
]);

export function mobileNavMeta(to: string): { label: string; icon: LucideIcon } {
  return META.get(to) ?? { label: to, icon: Home };
}

/**
 * Barra inferior (somente celular) com o FAB de captura no centro.
 *
 * Os módulos das pontas são configuráveis em Meu Espaço → Barra inferior
 * (3 a 5 atalhos). A captura rápida é fixa: fica na zona do polegar, abre a
 * folha inferior e o conteúdo reserva espaço para nada ficar atrás da barra.
 */
export function BottomNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  const raw = useSettingsStore((s) => s.values[MOBILE_NAV_KEY]);
  const nav = parseMobileNav(raw);
  const items = nav.map((to) => ({ to, ...mobileNavMeta(to) }));
  const leftCount = Math.ceil(items.length / 2);
  const left = items.slice(0, leftCount);
  const right = items.slice(leftCount);

  return (
    <nav
      aria-label="Navegação principal"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden"
    >
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center justify-between gap-0.5 rounded-[24px] border border-[var(--glass-border)] bg-[var(--bg-elev)] p-1.5 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.42)]">
        {left.map((item) => <NavItem key={item.to} {...item} />)}

        <div className="relative -mt-6 flex w-[64px] shrink-0 justify-center">
          <button
            type="button"
            className="fab"
            onClick={onQuickAdd}
            aria-label="Captura rápida: nova tarefa, evento, hábito ou nota"
            aria-haspopup="dialog"
          >
            <Plus className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        {right.map((item) => <NavItem key={item.to} {...item} />)}
      </div>
    </nav>
  );
}

function NavItem({ to, label, icon: Icon }: { to: string; label: string; icon: LucideIcon }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'group flex min-h-[58px] min-w-0 flex-1 select-none flex-col items-center justify-center gap-1 rounded-[16px] px-0.5 pb-1.5 pt-1 text-[10.5px] font-semibold leading-none tracking-[0] transition-colors duration-150 active:scale-95',
          isActive ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'flex h-8 w-11 items-center justify-center rounded-full transition-all duration-200',
              isActive ? 'bg-[var(--accent-muted)]' : 'group-hover:bg-[var(--bg-muted)]',
            )}
          >
            <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
          </span>
          <span className="max-w-full truncate">{label}</span>
          {isActive && <span className="sr-only">(página atual)</span>}
        </>
      )}
    </NavLink>
  );
}
