export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Data no formato YYYY-MM-DD que existe de fato no calendário. */
export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-').map(Number);
  const y = parts[0] as number;
  const m = parts[1] as number;
  const d = parts[2] as number;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function formatDateBR(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatTime(time: string | null | undefined): string {
  if (!time) return '';
  return time.slice(0, 5);
}

export function isPastDate(isoDate: string, today = todayISO()): boolean {
  return isoDate < today;
}

export function isToday(isoDate: string | null | undefined): boolean {
  if (!isoDate) return false;
  return isoDate === todayISO();
}

export function isWithinNextDays(isoDate: string, days: number, from = todayISO()): boolean {
  if (isoDate < from) return false;
  const start = new Date(from + 'T00:00:00');
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  const target = new Date(isoDate + 'T00:00:00');
  return target >= start && target <= end;
}

export function minutesSinceMidnight(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function weekdayName(date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(date);
}

export function monthName(date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(date);
}

export function capitalize(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function getGreeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
