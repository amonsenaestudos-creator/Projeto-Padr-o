import type { ReactNode } from 'react';
import { cn } from '@/utils/date';

interface Props {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Linha secundária abaixo do título (chips, status, data). */
  meta?: ReactNode;
  className?: string;
}

/**
 * Cabeçalho padrão das páginas.
 *
 * Antes cada página repetia `<p className="section-title">` + `<h1>` à mão,
 * o que gerava diferenças de espaçamento entre módulos. Este componente é a
 * única fonte de verdade para hierarquia do topo da tela.
 */
export function PageHeader({ eyebrow, title, description, actions, meta, className }: Props) {
  return (
    <header className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && <p className="section-title">{eyebrow}</p>}
        <h1 className={cn('page-title', eyebrow ? 'mt-1.5' : 'mt-0')}>{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-[62ch] text-[13px] leading-5 text-[var(--text-muted)]">{description}</p>
        )}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:justify-end [&>*]:max-w-full">{actions}</div>}
    </header>
  );
}
