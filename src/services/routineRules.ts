import type { RoutineActivityKind, RoutineWithActivities } from '@/types';
import { formatDateBR } from '@/utils/date';

/**
 * Rotina adaptativa por regras (funções puras, sem banco e sem React).
 *
 * Uma regra descreve um bloco que pode aparecer em certos dias:
 * - weekday: dias da semana escolhidos;
 * - monthday: dias fixos do mês (ex.: todo dia 5 e 20);
 * - interval: a cada N dias contados a partir de uma data-âncora;
 * - seasonal: período do ano (MM-DD a MM-DD, inclusive, podendo virar o ano).
 *
 * Exceções (datas YYYY-MM-DD) cancelam a regra naquele dia. As regras nunca
 * entram sozinhas na rotina: cada bloco proposto tem origem visível e só vale
 * depois de aceito, ajustado ou ignorado pela pessoa.
 */

export type RoutineRuleKind = 'weekday' | 'monthday' | 'interval' | 'seasonal';
export type RuleDecisionStatus = 'accepted' | 'adjusted' | 'ignored';

export interface RoutineRule {
  id: string;
  title: string;
  kind: RoutineRuleKind;
  startTime: string;
  endTime: string;
  activityKind: RoutineActivityKind;
  notes: string;
  active: boolean;
  /** 0 = domingo ... 6 = sábado. Usado no tipo weekday. */
  weekdays: number[];
  /** Dias do mês (1..31). Usado no tipo monthday. */
  monthDays: number[];
  /** A cada quantos dias. Usado no tipo interval. */
  everyDays: number;
  /** Data-âncora YYYY-MM-DD do tipo interval. */
  anchorDate: string;
  /** Início e fim do período no formato MM-DD (inclusive). Usados no tipo seasonal. */
  seasonStart: string;
  seasonEnd: string;
  /** Datas YYYY-MM-DD em que a regra não vale. */
  exceptions: string[];
}

export interface RuleDecision {
  ruleId: string;
  date: string;
  status: RuleDecisionStatus;
  startTime: string | null;
  endTime: string | null;
  updatedAt: string;
}

export interface BusyBlock {
  label: string;
  start: number;
  end: number;
}

export interface RuleBlock {
  rule: RoutineRule;
  date: string;
  startMin: number;
  endMin: number;
  /** Horário original da regra, antes de um ajuste. */
  baseStartMin: number;
  baseEndMin: number;
  status: 'suggested' | 'accepted' | 'adjusted';
  origin: string;
  decision: RuleDecision | null;
}

export interface IgnoredRuleBlock {
  rule: RoutineRule;
  date: string;
  startMin: number;
  endMin: number;
  origin: string;
  decision: RuleDecision;
}

export interface RuleProposal {
  blocks: RuleBlock[];
  skipped: Array<{ rule: RoutineRule; date: string; reason: string }>;
  ignored: IgnoredRuleBlock[];
}

export const RULE_KIND_LABEL: Record<RoutineRuleKind, string> = {
  weekday: 'Dias da semana',
  monthday: 'Dia do mês',
  interval: 'A cada N dias',
  seasonal: 'Período do ano',
};

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAY_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MD_RE = /^(\d{2})-(\d{2})$/;

/* ------------------------------- utilidades ------------------------------- */

function isValidISODate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function isValidMMDD(value: string): boolean {
  const m = MD_RE.exec(value);
  if (!m) return false;
  const mo = Number(m[1]); const d = Number(m[2]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  const dt = new Date(2000, mo - 1, d); // 2000 é bissexto: aceita 02-29
  return dt.getMonth() === mo - 1 && dt.getDate() === d;
}

function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
}

export function clockToMin(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minToClock(total: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(total)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function daysBetweenISO(from: string, to: string): number {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

function weekdayOfISO(date: string): number {
  return new Date(`${date}T00:00:00`).getDay();
}

function mdToBR(md: string): string {
  return `${md.slice(3, 5)}/${md.slice(0, 2)}`;
}

/* ------------------------- persistência (JSON puro) ------------------------ */

function normalizeIntList(value: unknown, min: number, max: number): number[] {
  if (!Array.isArray(value)) return [];
  const out = new Set<number>();
  for (const raw of value) {
    const n = Number(raw);
    if (Number.isInteger(n) && n >= min && n <= max) out.add(n);
  }
  return Array.from(out).sort((a, b) => a - b);
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((v) => String(v)).filter((v) => isValidISODate(v))));
}

const RULE_KINDS: RoutineRuleKind[] = ['weekday', 'monthday', 'interval', 'seasonal'];
const ACTIVITY_KINDS: RoutineActivityKind[] = ['focus', 'study', 'meal', 'exercise', 'rest', 'custom'];

function normalizeRule(raw: any): RoutineRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id ?? '').trim();
  const title = String(raw.title ?? '').trim();
  if (!id || !title) return null;
  const kind: RoutineRuleKind = RULE_KINDS.includes(raw.kind) ? raw.kind : 'weekday';
  const startTime = typeof raw.startTime === 'string' && isValidTime(raw.startTime) ? raw.startTime : '08:00';
  const endTime = typeof raw.endTime === 'string' && isValidTime(raw.endTime) && raw.endTime > startTime ? raw.endTime : minToClock(clockToMin(startTime) + 30);
  const activityKind: RoutineActivityKind = ACTIVITY_KINDS.includes(raw.activityKind) ? raw.activityKind : 'custom';
  const everyRaw = Number(raw.everyDays);
  const everyDays = Number.isInteger(everyRaw) && everyRaw >= 1 && everyRaw <= 365 ? everyRaw : 7;
  const anchorDate = typeof raw.anchorDate === 'string' && isValidISODate(raw.anchorDate) ? raw.anchorDate : '';
  const seasonStart = typeof raw.seasonStart === 'string' && isValidMMDD(raw.seasonStart) ? raw.seasonStart : '12-01';
  const seasonEnd = typeof raw.seasonEnd === 'string' && isValidMMDD(raw.seasonEnd) ? raw.seasonEnd : '02-28';
  const weekdays = normalizeIntList(raw.weekdays, 0, 6);
  const monthDays = normalizeIntList(raw.monthDays, 1, 31);
  const exceptions = normalizeStringList(raw.exceptions).filter(isValidISODate).sort();
  return {
    id, title, kind, startTime, endTime, activityKind,
    notes: String(raw.notes ?? '').trim(), active: raw.active !== false,
    weekdays: kind === 'weekday' ? (weekdays.length > 0 ? weekdays : [1, 2, 3, 4, 5]) : weekdays,
    monthDays, everyDays, anchorDate, seasonStart, seasonEnd, exceptions,
  };
}

export function parseRoutineRules(raw: string | null | undefined): RoutineRule[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const rules: RoutineRule[] = [];
    for (const item of parsed) {
      const rule = normalizeRule(item);
      if (!rule || seen.has(rule.id)) continue;
      seen.add(rule.id);
      rules.push(rule);
    }
    return rules;
  } catch {
    return [];
  }
}

export function serializeRoutineRules(rules: RoutineRule[]): string {
  return JSON.stringify(rules);
}

export function parseRuleDecisions(raw: string | null | undefined): RuleDecision[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: RuleDecision[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const ruleId = String(item.ruleId ?? '').trim();
      const date = String(item.date ?? '');
      const status = item.status;
      if (!ruleId || !isValidISODate(date)) continue;
      if (status !== 'accepted' && status !== 'adjusted' && status !== 'ignored') continue;
      const key = `${ruleId}:${date}`;
      if (seen.has(key)) continue;
      const startTime = typeof item.startTime === 'string' && isValidTime(item.startTime) ? item.startTime : null;
      const endTime = typeof item.endTime === 'string' && isValidTime(item.endTime) ? item.endTime : null;
      if (status === 'adjusted' && (!startTime || !endTime || endTime <= startTime)) continue;
      seen.add(key);
      out.push({
        ruleId, date, status,
        startTime: status === 'adjusted' ? startTime : null,
        endTime: status === 'adjusted' ? endTime : null,
        updatedAt: String(item.updatedAt ?? ''),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeRuleDecisions(decisions: RuleDecision[]): string {
  return JSON.stringify(decisions);
}

/* -------------------------------- validação ------------------------------- */

/** Devolve a mensagem de erro ou null se a regra estiver válida. */
export function validateRoutineRule(rule: RoutineRule): string | null {
  if (!rule.title.trim()) return 'Dê um nome à regra.';
  if (!isValidTime(rule.startTime) || !isValidTime(rule.endTime)) return 'Informe início e fim válidos (HH:MM).';
  if (rule.endTime <= rule.startTime) return 'O término precisa ser depois do início.';
  if (rule.kind === 'weekday' && rule.weekdays.length === 0) return 'Escolha pelo menos um dia da semana.';
  if (rule.kind === 'monthday') {
    if (rule.monthDays.length === 0) return 'Escolha pelo menos um dia do mês (1 a 31).';
    if (rule.monthDays.some((d) => !Number.isInteger(d) || d < 1 || d > 31)) return 'Os dias do mês precisam estar entre 1 e 31.';
  }
  if (rule.kind === 'interval') {
    if (!Number.isInteger(rule.everyDays) || rule.everyDays < 1 || rule.everyDays > 365) return 'Escolha de quantos em quantos dias (1 a 365).';
    if (!isValidISODate(rule.anchorDate)) return 'Escolha a data de início da contagem.';
  }
  if (rule.kind === 'seasonal') {
    if (!isValidMMDD(rule.seasonStart) || !isValidMMDD(rule.seasonEnd)) return 'Informe o início e o fim do período.';
  }
  for (const ex of rule.exceptions) {
    if (!isValidISODate(ex)) return 'Há uma exceção com data inválida.';
  }
  return null;
}

/** Valida o horário de um ajuste pontual. */
export function validateAdjustedTime(startTime: string, endTime: string): string | null {
  if (!isValidTime(startTime) || !isValidTime(endTime)) return 'Informe início e fim válidos (HH:MM).';
  if (endTime <= startTime) return 'O término precisa ser depois do início.';
  return null;
}

/* --------------------------------- regras --------------------------------- */

/** A regra vale para esta data? Considera ativa, exceções e o tipo da regra. */
export function ruleMatchesOn(rule: RoutineRule, date: string): boolean {
  if (!rule.active) return false;
  if (!isValidISODate(date)) return false;
  if (rule.exceptions.includes(date)) return false;
  switch (rule.kind) {
    case 'weekday':
      return rule.weekdays.includes(weekdayOfISO(date));
    case 'monthday':
      return rule.monthDays.includes(Number(date.slice(8, 10)));
    case 'interval': {
      if (!isValidISODate(rule.anchorDate) || rule.everyDays < 1) return false;
      const diff = daysBetweenISO(rule.anchorDate, date);
      return diff >= 0 && diff % rule.everyDays === 0;
    }
    case 'seasonal': {
      const md = date.slice(5, 10);
      if (rule.seasonStart <= rule.seasonEnd) return md >= rule.seasonStart && md <= rule.seasonEnd;
      return md >= rule.seasonStart || md <= rule.seasonEnd;
    }
    default:
      return false;
  }
}

/** Texto curto da origem: por que a regra se aplica (sem prefixo "Regra:"). */
export function describeRule(rule: Pick<RoutineRule, 'kind' | 'weekdays' | 'monthDays' | 'everyDays' | 'anchorDate' | 'seasonStart' | 'seasonEnd' | 'exceptions'>): string {
  let base: string;
  switch (rule.kind) {
    case 'weekday':
      base = rule.weekdays.length >= 7
        ? 'Todos os dias da semana'
        : `Toda semana: ${rule.weekdays.map((d) => WEEKDAY_SHORT[d] ?? String(d)).join(', ')}`;
      break;
    case 'monthday': {
      const sorted = [...rule.monthDays].sort((a, b) => a - b);
      base = `Todo dia ${sorted.join(', ')} do mês`;
      break;
    }
    case 'interval':
      base = `A cada ${rule.everyDays} ${rule.everyDays === 1 ? 'dia' : 'dias'}${isValidISODate(rule.anchorDate) ? `, a partir de ${formatDateBR(rule.anchorDate)}` : ''}`;
      break;
    case 'seasonal':
      base = `De ${mdToBR(rule.seasonStart)} a ${mdToBR(rule.seasonEnd)} (todos os dias do período)`;
      break;
    default:
      base = 'Regra';
  }
  if (rule.exceptions.length === 0) return base;
  return `${base} · exceto ${rule.exceptions.map((d) => formatDateBR(d)).join(', ')}`;
}

export function ruleOrigin(rule: RoutineRule): string {
  return `Regra: ${describeRule(rule)}`;
}

export function weekdayLabel(day: number): string {
  return WEEKDAY_LONG[day] ?? String(day);
}

/* ------------------------------ decisões puras ----------------------------- */

export function ruleDecisionKey(ruleId: string, date: string): string {
  return `${ruleId}:${date}`;
}

/** Grava (ou substitui) a decisão de uma regra em uma data. */
export function setRuleDecision(
  decisions: RuleDecision[],
  ruleId: string,
  date: string,
  status: RuleDecisionStatus,
  times: { startTime?: string | null; endTime?: string | null } = {},
  updatedAt: string = new Date().toISOString(),
): RuleDecision[] {
  const startTime = status === 'adjusted' && times.startTime && isValidTime(times.startTime) ? times.startTime : null;
  const endTime = status === 'adjusted' && times.endTime && isValidTime(times.endTime) ? times.endTime : null;
  if (status === 'adjusted' && (!startTime || !endTime || endTime <= startTime)) {
    throw new Error('Horário de ajuste inválido.');
  }
  const next: RuleDecision = {
    ruleId, date, status,
    startTime: status === 'adjusted' ? startTime : null,
    endTime: status === 'adjusted' ? endTime : null,
    updatedAt,
  };
  return [...decisions.filter((d) => !(d.ruleId === ruleId && d.date === date)), next];
}

export function removeRuleDecision(decisions: RuleDecision[], ruleId: string, date: string): RuleDecision[] {
  return decisions.filter((d) => !(d.ruleId === ruleId && d.date === date));
}

/* --------------------------- proposta sem sobreposição --------------------- */

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function decisionTimes(rule: RoutineRule, decision: RuleDecision | null): { startMin: number; endMin: number; baseStartMin: number; baseEndMin: number } {
  const baseStartMin = clockToMin(rule.startTime);
  const baseEndMin = Math.max(baseStartMin + 5, clockToMin(rule.endTime));
  if (decision?.status === 'adjusted' && decision.startTime && decision.endTime) {
    const adjustedStart = clockToMin(decision.startTime);
    const adjustedEnd = clockToMin(decision.endTime);
    if (adjustedEnd > adjustedStart) return { startMin: adjustedStart, endMin: adjustedEnd, baseStartMin, baseEndMin };
  }
  return { startMin: baseStartMin, endMin: baseEndMin, baseStartMin, baseEndMin };
}

/**
 * Propõe os blocos das regras para uma data, sem sobreposição:
 * - nunca sobrepõe faixas já ocupadas (rotina fixa, compromissos) nem outro bloco proposto;
 * - decisões já aceitas/ajustadas têm prioridade sobre sugestões novas;
 * - regras ignoradas não ocupam horário e aparecem em `ignored` para poder desfazer.
 */
export function proposeRuleBlocks(input: {
  rules: RoutineRule[];
  date: string;
  decisions: RuleDecision[];
  busy: BusyBlock[];
}): RuleProposal {
  const { rules, date, decisions, busy } = input;
  const matching = rules.filter((r) => ruleMatchesOn(r, date));
  const decisionFor = (ruleId: string): RuleDecision | null =>
    decisions.find((d) => d.ruleId === ruleId && d.date === date) ?? null;

  const ignored: IgnoredRuleBlock[] = [];
  const candidates: Array<{ rule: RoutineRule; decision: RuleDecision | null; startMin: number; endMin: number; baseStartMin: number; baseEndMin: number; rank: number }> = [];
  for (const rule of matching) {
    const decision = decisionFor(rule.id);
    const times = decisionTimes(rule, decision);
    if (decision?.status === 'ignored') {
      ignored.push({ rule, date, startMin: times.startMin, endMin: times.endMin, origin: ruleOrigin(rule), decision });
      continue;
    }
    const rank = decision?.status === 'accepted' || decision?.status === 'adjusted' ? 0 : 1;
    candidates.push({ rule, decision, ...times, rank });
  }
  candidates.sort((a, b) =>
    a.rank - b.rank || a.startMin - b.startMin || a.endMin - b.endMin || a.rule.title.localeCompare(b.rule.title, 'pt-BR'));

  const blocks: RuleBlock[] = [];
  const skipped: RuleProposal['skipped'] = [];
  for (const c of candidates) {
    const conflictBusy = busy.find((b) => b.end > b.start && overlaps(c.startMin, c.endMin, b.start, b.end));
    if (conflictBusy) {
      skipped.push({ rule: c.rule, date, reason: `Conflita com “${conflictBusy.label}” (${minToClock(conflictBusy.start)}–${minToClock(conflictBusy.end)})` });
      continue;
    }
    const conflictBlock = blocks.find((p) => overlaps(c.startMin, c.endMin, p.startMin, p.endMin));
    if (conflictBlock) {
      skipped.push({ rule: c.rule, date, reason: `Conflita com o bloco “${conflictBlock.rule.title}” (${minToClock(conflictBlock.startMin)}–${minToClock(conflictBlock.endMin)})` });
      continue;
    }
    const status: RuleBlock['status'] = c.decision?.status === 'accepted' ? 'accepted' : c.decision?.status === 'adjusted' ? 'adjusted' : 'suggested';
    blocks.push({
      rule: c.rule, date, startMin: c.startMin, endMin: c.endMin,
      baseStartMin: c.baseStartMin, baseEndMin: c.baseEndMin,
      status, origin: ruleOrigin(c.rule), decision: c.decision,
    });
  }
  blocks.sort((a, b) => a.startMin - b.startMin || a.rule.title.localeCompare(b.rule.title, 'pt-BR'));
  return { blocks, skipped, ignored };
}

/**
 * Converte blocos já aceitos/ajustados em rotinas "virtuais" só para o cálculo
 * de carga do dia (evaluateDayLoad/expandRoutineDay). Não são gravados no banco
 * e não devem ser usados para criar registros em routine_logs.
 */
export function ruleBlocksToPseudoRoutines(blocks: RuleBlock[]): RoutineWithActivities[] {
  return blocks
    .filter((b) => b.status === 'accepted' || b.status === 'adjusted')
    .map((b) => {
      const routineId = `rule:${b.rule.id}`;
      const activityId = `rule-activity:${b.rule.id}`;
      const ts = `${b.date}T00:00:00.000Z`;
      return {
        id: routineId,
        title: `Regra · ${b.rule.title}`,
        description: describeRule(b.rule),
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        color: 'sage',
        active: true,
        createdAt: ts,
        updatedAt: ts,
        activities: [{
          id: activityId, routineId, title: b.rule.title,
          startTime: minToClock(b.startMin), endTime: minToClock(b.endMin),
          kind: b.rule.activityKind, notes: b.rule.notes, sortOrder: 0, createdAt: ts, updatedAt: ts,
        }],
      };
    });
}
