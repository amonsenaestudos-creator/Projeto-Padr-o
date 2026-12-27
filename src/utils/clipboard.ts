/**
 * Copia texto para a área de transferência.
 * Usa a API moderna quando disponível (contexto seguro) e cai para o
 * `execCommand('copy')` legado em WebViews/navegadores antigos.
 * Devolve `false` em vez de fingir sucesso.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* tenta o fallback */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch { return false; }
}
