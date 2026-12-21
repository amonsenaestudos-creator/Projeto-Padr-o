import { useEffect, useState } from 'react';

/**
 * Consulta uma media query CSS reativa (ex.: `(min-width: 1024px)`).
 * Em ambientes sem `matchMedia` (testes antigos, SSR) devolve `false`.
 */
export function useMediaQuery(query: string): boolean {
  const read = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  };
  const [matches, setMatches] = useState<boolean>(read);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    // Safari antigo / WebView: API legada.
    media.addListener?.(onChange);
    return () => media.removeListener?.(onChange);
  }, [query]);

  return matches;
}
