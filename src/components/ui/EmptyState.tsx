import type { ComponentType, ReactNode } from 'react';
import type { LucideProps } from 'lucide-react';
import { cn } from '@/utils/date';

interface Props {
  icon?: ComponentType<LucideProps>;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Estado vazio padrão: explica o que é, por que está vazio e qual é a
 * próxima ação — sempre com uma única ação principal.
 */
export function EmptyState({ icon: Icon, title, description, action, compact, className }: Props) {
  return (
    <div className={cn('ui-empty', compact && 'gap-1.5 px-4 py-5', className)}>
      {Icon && (
        <span className="ui-empty-icon" aria-hidden="true">
          <Icon size={compact ? 18 : 20} strokeWidth={1.7} />
        </span>
      )}
      <p className="ui-empty-title">{title}</p>
      {description && <p className="ui-empty-text">{description}</p>}
      {action && <div className="mt-1.5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
