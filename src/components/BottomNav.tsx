import { NavLink } from 'react-router-dom';
import { CalendarDays, Home, ListChecks, Menu, Plus } from 'lucide-react';
import { cn } from '@/utils/date';

const items = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/menu', label: 'Menu', icon: Menu },
];

/**
 * Barra inferior com a ação principal no meio (zona do polegar).
 * Os quatro atalhos ficam nas pontas; a captura rápida abre a folha inferior.
 */
export function BottomNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  const left = items.slice(0, 2);
  const right = items.slice(2);

  return (
    <nav
      aria-label="Navegação principal"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden"
    >
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center justify-between gap-1 rounded-[26px] border border-[var(--glass-border)] bg-[color-mix(in_srgb,var(--bg-elev)_86%,transparent)] p-1.5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        {left.map((item) => <NavItem key={item.to} {...item} />)}

        <div className="relative -mt-6 flex w-16 shrink-0 justify-center">
          <button type="button" className="fab" onClick={onQuickAdd} aria-label="Captura rápida: nova tarefa, evento, hábito ou nota">
            <Plus className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        {right.map((item) => <NavItem key={item.to} {...item} />)}
      </div>
    </nav>
  );
}

function NavItem({ to, label, icon: Icon }: { to: string; label: string; icon: typeof Home }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'group flex min-h-[56px] flex-1 select-none flex-col items-center justify-center gap-1 rounded-[16px] px-1 pb-1.5 pt-1 text-[10.5px] font-semibold tracking-[0.01em] transition-colors duration-150 active:scale-95',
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
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}
