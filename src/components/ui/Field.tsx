import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/utils/date';

interface Props {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Campo de formulário com rótulo, dica e erro junto ao input.
 * Injeta `id`, `aria-invalid` e `aria-describedby` no controle filho.
 */
export function Field({ label, htmlFor, hint, error, required, className, children }: Props) {
  const hintId = htmlFor ? `${htmlFor}-hint` : undefined;
  const errorId = htmlFor ? `${htmlFor}-error` : undefined;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  const control =
    isValidElement(children) && (htmlFor || error)
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id: htmlFor,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': describedBy,
          className: cn(
            (children as ReactElement<{ className?: string }>).props.className,
            error && 'input-invalid',
          ),
        })
      : children;

  return (
    <div className={cn('min-w-0', className)}>
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required && <span className="ml-0.5 text-[var(--danger)]" aria-hidden="true">*</span>}
      </label>
      {control}
      {hint && !error && <span id={hintId} className="field-hint">{hint}</span>}
      {error && <span id={errorId} className="field-error">{error}</span>}
    </div>
  );
}
