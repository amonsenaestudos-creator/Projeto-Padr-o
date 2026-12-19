import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { cn } from '@/utils/date';

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ComponentType<LucideProps>;
}

interface Props<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/** Alternador de modo (Dia/Semana, filtros). Estado nunca depende só de cor. */
export function Segmented<T extends string>({ options, value, onChange, label, className }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={cn('segmented max-w-full overflow-x-auto', className)}>
      {options.map((option) => {
        const Icon = option.icon;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            className="min-w-0"
            onClick={() => onChange(option.value)}
          >
            {Icon && <Icon size={14} strokeWidth={1.9} aria-hidden="true" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
