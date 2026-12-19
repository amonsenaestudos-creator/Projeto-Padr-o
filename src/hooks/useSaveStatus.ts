import { useCallback, useEffect, useRef, useState } from 'react';
import type { StatusTone } from '@/components/ui/StatusMessage';

interface State {
  message: string | null;
  tone: StatusTone;
}

/**
 * Feedback de salvamento/erro com anúncio para leitor de tela.
 * Some sozinho depois de alguns segundos para não poluir a tela.
 */
export function useSaveStatus(autoClearMs = 4000) {
  const [state, setState] = useState<State>({ message: null, tone: 'info' });
  const timer = useRef<number | undefined>(undefined);

  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    setState({ message: null, tone: 'info' });
  }, []);

  const show = useCallback((message: string, tone: StatusTone = 'info') => {
    window.clearTimeout(timer.current);
    setState({ message, tone });
    if (tone === 'ok') timer.current = window.setTimeout(() => setState({ message: null, tone: 'info' }), autoClearMs);
  }, [autoClearMs]);

  const error = useCallback((err: unknown, fallback = 'Não foi possível salvar. Tente de novo.') => {
    show(err instanceof Error && err.message ? err.message : fallback, 'error');
  }, [show]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { ...state, show, error, clear };
}
