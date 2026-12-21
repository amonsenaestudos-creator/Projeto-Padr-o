/**
 * Importação de calendário .ics com prévia, validação e deduplicação.
 *
 * A leitura do arquivo já existe em `calendarIcs.ts` (`parseIcs`). Aqui ficam
 * o plano (o que entra, o que é duplicado, o que é inválido), a aplicação com
 * relato de falhas parciais e a busca dos compromissos existentes para comparar.
 * Nada é enviado a servidores: o arquivo é lido no próprio aparelho.
 */
import type { EventItem } from '@/types';
import { guessEventType, parseIcs, type IcsEvent } from './calendarIcs';
import { isValidDate } from './diagnostics';
import { createEvent, deleteEvent, listEvents } from './events';

export type IcsCandidateStatus = 'new' | 'duplicate' | 'invalid';

export interface IcsImportCandidate extends IcsEvent {
  index: number;
  type: EventItem['type'];
  status: IcsCandidateStatus;
  reason?: string;
  duplicateOf?: string;
}

export interface IcsImportPlan {
  candidates: IcsImportCandidate[];
  summary: { total: number; newCount: number; duplicates: number; invalid: number };
  warnings: string[];
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const lower = (value: string) => value.trim().toLowerCase();

/** Mesma chave usada pela troca JSON: título + data + horário de início. */
export function icsEventKey(title: string, startDate: string, startTime: string | null): string {
  return `${lower(title)}|${startDate}|${startTime ?? ''}`;
}

function validate(event: IcsEvent): string | null {
  if (!event.title.trim()) return 'Sem título.';
  if (!isValidDate(event.startDate)) return 'Data de início ausente ou inválida.';
  if (event.startTime && !TIME_RE.test(event.startTime)) return 'Horário de início inválido.';
  if (event.endTime && !TIME_RE.test(event.endTime)) return 'Horário de término inválido.';
  if (event.endDate && !isValidDate(event.endDate)) return 'Data de término inválida.';
  if (event.endDate) {
    const start = `${event.startDate}T${event.startTime ?? '00:00'}`;
    const end = `${event.endDate}T${event.endTime ?? '23:59'}`;
    if (end < start) return 'Término anterior ao início.';
  }
  return null;
}

/**
 * Monta o plano de importação sem gravar nada.
 * `existing` são os compromissos já salvos que podem conflitar com o arquivo.
 */
export function planIcsImport(
  text: string,
  existing: Array<Pick<EventItem, 'id' | 'title' | 'startDate' | 'startTime'>>,
): IcsImportPlan {
  const parsed = parseIcs(text);
  const existingByKey = new Map<string, string>();
  for (const event of existing) {
    existingByKey.set(icsEventKey(event.title, event.startDate, event.startTime), event.id);
  }
  const seenInFile = new Map<string, number>();
  const warnings: string[] = [];

  const candidates: IcsImportCandidate[] = parsed.map((event, index) => {
    const type = guessEventType(event.title);
    const problem = validate(event);
    if (problem) return { ...event, index, type, status: 'invalid' as const, reason: problem };
    const key = icsEventKey(event.title, event.startDate, event.startTime);
    const existingId = existingByKey.get(key);
    if (existingId) return { ...event, index, type, status: 'duplicate' as const, duplicateOf: existingId, reason: 'Já existe um compromisso com este título, data e horário.' };
    const firstIndex = seenInFile.get(key);
    if (firstIndex !== undefined) return { ...event, index, type, status: 'duplicate' as const, reason: `Repetido dentro do próprio arquivo (item ${firstIndex + 1}).` };
    seenInFile.set(key, index);
    return { ...event, index, type, status: 'new' as const };
  });

  if (parsed.length === 0) warnings.push('O arquivo é um calendário válido, mas não tem nenhum compromisso com título e data que possa ser lido.');
  if (parsed.length >= 2000) warnings.push('O arquivo tem mais de 2.000 compromissos: apenas os primeiros 2.000 foram considerados.');
  const recurring = (text.match(/^RRULE:/gim) ?? []).length;
  if (recurring > 0) warnings.push(`${recurring} compromisso(s) têm recorrência (RRULE): o ORBE importa apenas a primeira ocorrência de cada um.`);
  if (/^BEGIN:VTIMEZONE/im.test(text)) warnings.push('O arquivo traz fuso horário (VTIMEZONE): os horários são tratados como horário local do aparelho.');

  const summary = {
    total: candidates.length,
    newCount: candidates.filter((item) => item.status === 'new').length,
    duplicates: candidates.filter((item) => item.status === 'duplicate').length,
    invalid: candidates.filter((item) => item.status === 'invalid').length,
  };
  return { candidates, summary, warnings };
}

export interface IcsImportResult {
  created: number;
  failed: Array<{ title: string; error: string }>;
  createdIds: string[];
}

/** Cria apenas os candidatos novos do plano; falhas parciais são relatadas, não escondidas. */
export async function applyIcsImport(plan: IcsImportPlan): Promise<IcsImportResult> {
  const result: IcsImportResult = { created: 0, failed: [], createdIds: [] };
  for (const candidate of plan.candidates) {
    if (candidate.status !== 'new') continue;
    try {
      const created = await createEvent({
        title: candidate.title,
        description: candidate.description,
        type: candidate.type,
        startDate: candidate.startDate,
        startTime: candidate.startTime,
        endDate: candidate.endDate,
        endTime: candidate.endTime,
        location: candidate.location,
      });
      result.created += 1;
      result.createdIds.push(created.id);
    } catch (err) {
      result.failed.push({ title: candidate.title, error: err instanceof Error ? err.message : 'Falha desconhecida' });
    }
  }
  return result;
}

/** Desfaz uma importação: envia para a lixeira os compromissos criados por ela. */
export async function undoIcsImport(createdIds: string[]): Promise<{ removed: number; failed: number }> {
  let removed = 0;
  let failed = 0;
  for (const id of createdIds) {
    try {
      await deleteEvent(id);
      removed += 1;
    } catch {
      failed += 1;
    }
  }
  return { removed, failed };
}

/** Compromissos já salvos (janela ampla) para a checagem de duplicados. */
export async function loadExistingForIcsImport(): Promise<Array<Pick<EventItem, 'id' | 'title' | 'startDate' | 'startTime'>>> {
  return listEvents('2000-01-01', '2100-12-31');
}
