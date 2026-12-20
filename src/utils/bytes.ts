/** Formata bytes em texto curto e legível (pt-BR). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exp;
  const rounded = value >= 10 || exp === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${String(rounded).replace('.', ',')} ${units[exp]}`;
}

/** Texto de uso de armazenamento: "12 MB de 2 GB (1%)". */
export function storageLabel(usage: number, quota: number, pct: number | null): string {
  if (!quota) return formatBytes(usage);
  return `${formatBytes(usage)} de ${formatBytes(quota)}${pct !== null ? ` (${pct}%)` : ''}`;
}
