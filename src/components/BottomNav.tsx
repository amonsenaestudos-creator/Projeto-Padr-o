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
 * Barra inferior (somente celular) com cinco posições:
 * Início · Tarefas · captura rápida (FAB central) · Agenda · Menu.
 *
 * A captura fica na zona do polegar e abre a folha inferior; o conteúdo da
 * página reserva espaço (`pb`) para nada ficar atrás da barra, e a barra
 * respeita a safe area de aparelhos com gesto/entalhe.
 */
export function BottomNav({ onQuickAdd }: { onQuickAdd: () => void }) {
  const left = items.slice(0, 2);
  const right = items.slice(2);

  return (
    <nav
      aria-label="Navegação principal"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden"
    >
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center justify-between gap-0.5 rounded-[24px] border border-[var(--glass-border)] bg-[color-mix(in_srgb,var(--bg-elev)_92%,transparent)] p-1.5 shadow-[0_16px_40px_-18px_rgba(0,0,0,0.42)] backdrop-blur-md">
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

function NavItem({ to, label, icon: Icon }: { to: string; label: string; icon: typeof Home }) {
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
