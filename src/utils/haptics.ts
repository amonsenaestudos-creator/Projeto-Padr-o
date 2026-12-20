/**
 * Feedback tátil opcional via Web Vibration API.
 *
 * Só funciona em navegadores/aparelhos que suportam `navigator.vibrate`
 * (Android, na maioria). No iOS e no desktop a chamada é ignorada em silêncio —
 * o app nunca promete vibração onde ela não existe.
 */
export const HAPTICS_KEY = 'haptics_enabled';

export function hapticsSupported(): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  } catch {
    return false;
  }
}

export function vibrate(pattern: number | number[] = 12, enabled = true): boolean {
  if (!enabled) return false;
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}
