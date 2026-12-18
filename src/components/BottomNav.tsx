import { NavLink } from 'react-router-dom';
import { CalendarDays, CalendarRange, Home, ListChecks, Menu } from 'lucide-react';
import { cn } from '@/utils/date';

const items = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/planejamento', label: 'Rotina', icon: CalendarRange },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/menu', label: 'Menu', icon: Menu },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Navegação principal"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden"
    >
      <div className="pointer-events-auto mx-auto grid max-w-lg grid-cols-5 gap-1 rounded-[24px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--bg-elev)_88%,transparent)] p-1.5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'group flex min-h-[58px] select-none flex-col items-center justify-center gap-1 rounded-[14px] px-1 pb-1.5 pt-1 text-[10.5px] font-semibold tracking-[0.01em] transition-colors duration-150 active:scale-95',
                isActive ? 'text-[var(--accent)]' : 'text-[var(--text-soft)]',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-8 w-12 items-center justify-center rounded-full transition-all duration-200',
                    isActive ? 'bg-[var(--accent-muted)]' : 'group-hover:bg-[var(--bg-muted)]',
                  )}
                >
                  <item.icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
                </span>
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
