import { useEffect } from 'react';

/**
 * Avisa o navegador quando há alterações não salvas em um formulário
 * (fechar aba, recarregar ou sair da página). O fechamento dentro do app
 * deve usar um ConfirmDialog para oferecer “Descartar alterações”.
 */
export function useUnsavedChanges(when: boolean): void {
  useEffect(() => {
    if (!when) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [when]);
}
