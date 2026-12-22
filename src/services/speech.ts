/**
 * Leitura em voz alta das respostas do assistente.
 *
 * Usa a API do navegador (`speechSynthesis`). Não há serviço externo aqui: se o
 * aparelho tiver uma voz pt-BR instalada, ela fala; se não tiver, o botão mostra
 * que não está disponível em vez de fingir. Nem todo navegador oferece isso,
 * então tudo é verificado antes de usar.
 */

export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeaking(): void {
  if (!speechAvailable()) return;
  try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
}

/** Devolve true quando começou a falar. */
export function speak(text: string, onEnd?: () => void): boolean {
  if (!speechAvailable() || !text.trim()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 600));
    utterance.lang = 'pt-BR';
    utterance.rate = 1.02;
    utterance.pitch = 1;
    const voice = window.speechSynthesis.getVoices().find((item) => item.lang?.toLowerCase().startsWith('pt'));
    if (voice) utterance.voice = voice;
    if (onEnd) {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
