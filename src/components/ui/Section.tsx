import type { ReactNode } from 'react';
import { cn } from '@/utils/date';

interface Props {
  title?: ReactNode;
  hint?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}

/** Bloco de conteúdo com título e ações alinhados ao mesmo ritmo em todo o app. */
export function Section({ title, hint, actions, children, className, id }: Props) {
  return (
    <section id={id} className={cn('min-w-0', className)}>
      {(title || actions) && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <div className="min-w-0">
            {title && <h2 className="text-[14px] font-semibold tracking-[-0.01em]">{title}</h2>}
            {hint && <p className="mt-0.5 text-[12px] leading-4 text-[var(--text-soft)]">{hint}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
