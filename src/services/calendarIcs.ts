import type { EventItem } from '@/types';

/**
 * Importação/exportação de calendário em iCalendar (.ics).
 *
 * É a alternativa segura ao OAuth do Google Calendar: o usuário baixa o .ics no
 * Google/Outlook e importa aqui (ou exporta daqui e importa lá). Nada é enviado
 * para servidores de terceiros pelo app.
 *
 * Limites conhecidos (documentados na tela): fuso horário do arquivo é tratado
 * como horário local; RRULE (recorrência) não é expandida — só a primeira
 * ocorrência do VEVENT; VALARM é ignorado.
 */

export interface IcsEvent {
  uid: string;
  title: string;
  startDate: string;
  startTime: string | null;
  endDate: string | null;
  endTime: string | null;
  location: string;
  description: string;
}

function unfold(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && out.length > 0) out[out.length - 1] += line.slice(1);
    else out.push(line);
  }
  return out;
}

function unescape(value: string): string {
  return value.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}

function escape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Aceita 20260115T083000, 20260115T083000Z e 20260115 (dia inteiro). */
export function parseIcsDate(raw: string): { date: string; time: string | null } | null {
  const value = raw.trim().replace(/^;.*:/, '');
  const match = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?/);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  if (!year || !month || !day) return null;
  const date = `${year}-${month}-${day}`;
  const time = hour && minute ? `${hour}:${minute}` : null;
  return { date, time };
}

/** Extrai VEVENTs de um texto .ics. Ignora o que não sabe ler, sem quebrar. */
export function parseIcs(text: string): IcsEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('O arquivo não parece ser um calendário .ics.');
  const lines = unfold(text);
  const events: IcsEvent[] = [];
  let current: Partial<IcsEvent> | null = null;

  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) {
      current = { uid: '', title: '', startDate: '', startTime: null, endDate: null, endTime: null, location: '', description: '' };
      continue;
    }
    if (/^END:VEVENT/i.test(line)) {
      if (current && current.title && current.startDate) {
        events.push(current as IcsEvent);
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const separator = line.indexOf(':');
    if (separator < 0) continue;
    const rawKey = line.slice(0, separator).toUpperCase();
    const key = rawKey.split(';')[0] ?? '';
    const value = line.slice(separator + 1);

    if (key === 'UID') current.uid = value.trim();
    else if (key === 'SUMMARY') current.title = unescape(value).trim();
    else if (key === 'LOCATION') current.location = unescape(value).trim();
    else if (key === 'DESCRIPTION') current.description = unescape(value).trim();
    else if (key === 'DTSTART') {
      const parsed = parseIcsDate(line.slice(separator + 1));
      if (parsed) { current.startDate = parsed.date; current.startTime = parsed.time; }
    } else if (key === 'DTEND') {
      const parsed = parseIcsDate(line.slice(separator + 1));
      if (parsed) { current.endDate = parsed.date; current.endTime = parsed.time; }
    }
  }

  return events.slice(0, 2000);
}

function icsDate(date: string, time: string | null): string {
  const compact = date.replace(/-/g, '');
  if (!time) return compact;
  return `${compact}T${time.replace(':', '')}00`;
}

/** Gera um .ics a partir de compromissos reais do app. */
export function buildIcs(events: Array<Pick<EventItem, 'id' | 'title' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'location' | 'description'>>, now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Central de Rotina//PT-BR//',
    'CALSCALE:GREGORIAN',
  ];
  for (const event of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.id}@central-rotina`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`SUMMARY:${escape(event.title)}`);
    lines.push(`DTSTART:${icsDate(event.startDate, event.startTime)}`);
    if (event.endDate) lines.push(`DTEND:${icsDate(event.endDate, event.endTime ?? event.startTime)}`);
    else if (event.endTime) lines.push(`DTEND:${icsDate(event.startDate, event.endTime)}`);
    if (event.location) lines.push(`LOCATION:${escape(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${escape(event.description)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Sugestão de tipo de compromisso a partir do título importado. */
export function guessEventType(title: string): EventItem['type'] {
  const text = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/prova|avaliacao|exame/.test(text)) return 'exam';
  if (/aula|faculdade|ifba/.test(text)) return 'class';
  if (/treino|academia/.test(text)) return 'workout';
  if (/trabalho|entrega/.test(text)) return 'assignment';
  return 'appointment';
}

export function icsFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `central-rotina-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}.ics`;
}
