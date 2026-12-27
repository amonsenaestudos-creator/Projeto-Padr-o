import { describe, expect, it } from 'vitest';
import {
  describeRule, parseRoutineRules, parseRuleDecisions, proposeRuleBlocks, removeRuleDecision,
  ruleBlocksToPseudoRoutines, ruleMatchesOn, serializeRoutineRules, serializeRuleDecisions,
  setRuleDecision, validateAdjustedTime, validateRoutineRule, type RoutineRule,
} from './routineRules';

function rule(over: Partial<RoutineRule> = {}): RoutineRule {
  return {
    id: 'r1', title: 'Alongar', kind: 'weekday', startTime: '07:00', endTime: '07:20',
    activityKind: 'exercise', notes: '', active: true, weekdays: [1, 3, 5], monthDays: [],
    everyDays: 7, anchorDate: '', seasonStart: '12-01', seasonEnd: '02-28', exceptions: [],
    ...over,
  };
}

describe('regras de rotina — persistência e validação', () => {
  it('ignora JSON quebrado e normaliza campos ao ler', () => {
    expect(parseRoutineRules(undefined)).toEqual([]);
    expect(parseRoutineRules('{não é json')).toEqual([]);
    expect(parseRoutineRules('{"id":"x"}')).toEqual([]);
    const parsed = parseRoutineRules(JSON.stringify([
      { id: 'a', title: 'Leitura', kind: 'weekday', startTime: '20:00', endTime: '20:30', weekdays: [5, 1, 1, 9] },
      { id: 'a', title: 'Duplicada' },
      { id: 'b', title: 'Mensal', kind: 'monthday', startTime: '09:00', endTime: '10:00', monthDays: [20, 5] },
    ]));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.weekdays).toEqual([1, 5]);
    expect(parsed[1]?.monthDays).toEqual([5, 20]);
    expect(parseRoutineRules(serializeRoutineRules(parsed))).toEqual(parsed);
  });

  it('valida os quatro tipos de regra e ajustes de horário', () => {
    expect(validateRoutineRule(rule())).toBeNull();
    expect(validateRoutineRule(rule({ title: ' ' }))).toMatch(/nome/);
    expect(validateRoutineRule(rule({ startTime: '08:00', endTime: '07:00' }))).toMatch(/depois/);
    expect(validateRoutineRule(rule({ weekdays: [] }))).toMatch(/dia da semana/);
    expect(validateRoutineRule(rule({ kind: 'monthday', monthDays: [] }))).toMatch(/dia do mês/);
    expect(validateRoutineRule(rule({ kind: 'monthday', monthDays: [0] }))).toMatch(/1 e 31/);
    expect(validateRoutineRule(rule({ kind: 'interval', everyDays: 0, anchorDate: '2026-01-01' }))).toMatch(/quantos/);
    expect(validateRoutineRule(rule({ kind: 'interval', everyDays: 3, anchorDate: '' }))).toMatch(/início/);
    expect(validateRoutineRule(rule({ kind: 'seasonal', seasonStart: '13-01', seasonEnd: '02-01' }))).toMatch(/período/);
    expect(validateRoutineRule(rule({ exceptions: ['31/12/2026'] }))).toMatch(/exceção/);
    expect(validateAdjustedTime('08:00', '09:00')).toBeNull();
    expect(validateAdjustedTime('09:00', '08:00')).toMatch(/depois/);
  });
});

describe('regras de rotina — quando cada regra vale', () => {
  // 2027-01-04 é segunda-feira.
  it('dias da semana, exceções e pausa', () => {
    const r = rule({ weekdays: [1, 3, 5], exceptions: ['2027-01-06'] });
    expect(ruleMatchesOn(r, '2027-01-04')).toBe(true);
    expect(ruleMatchesOn(r, '2027-01-05')).toBe(false);
    expect(ruleMatchesOn(r, '2027-01-06')).toBe(false); // exceção numa quarta
    expect(ruleMatchesOn({ ...r, active: false }, '2027-01-04')).toBe(false);
  });

  it('dia do mês não "vaza" para o mês seguinte', () => {
    const r = rule({ kind: 'monthday', monthDays: [31] });
    expect(ruleMatchesOn(r, '2027-01-31')).toBe(true);
    expect(ruleMatchesOn(r, '2027-04-30')).toBe(false);
    expect(ruleMatchesOn(r, '2027-04-31')).toBe(false);
    expect(ruleMatchesOn(rule({ kind: 'monthday', monthDays: [5, 20] }), '2027-03-20')).toBe(true);
  });

  it('a cada N dias conta a partir da âncora e não dispara antes dela', () => {
    const r = rule({ kind: 'interval', everyDays: 3, anchorDate: '2027-01-10' });
    expect(ruleMatchesOn(r, '2027-01-09')).toBe(false);
    expect(ruleMatchesOn(r, '2027-01-10')).toBe(true);
    expect(ruleMatchesOn(r, '2027-01-11')).toBe(false);
    expect(ruleMatchesOn(r, '2027-01-13')).toBe(true);
    expect(ruleMatchesOn(r, '2027-01-16')).toBe(true);
  });

  it('período do ano funciona no mesmo ano e virando o ano', () => {
    const verao = rule({ kind: 'seasonal', seasonStart: '12-15', seasonEnd: '02-15' });
    expect(ruleMatchesOn(verao, '2027-12-15')).toBe(true);
    expect(ruleMatchesOn(verao, '2027-01-20')).toBe(true);
    expect(ruleMatchesOn(verao, '2027-12-14')).toBe(false);
    expect(ruleMatchesOn(verao, '2027-02-16')).toBe(false);
    const inverno = rule({ kind: 'seasonal', seasonStart: '06-01', seasonEnd: '08-31' });
    expect(ruleMatchesOn(inverno, '2027-07-10')).toBe(true);
    expect(ruleMatchesOn(inverno, '2027-05-31')).toBe(false);
  });

  it('descreve a origem em português', () => {
    expect(describeRule(rule())).toContain('seg, qua, sex');
    expect(describeRule(rule({ kind: 'monthday', monthDays: [20, 5] }))).toBe('Todo dia 5, 20 do mês');
    expect(describeRule(rule({ kind: 'interval', everyDays: 1, anchorDate: '2027-01-10' }))).toContain('A cada 1 dia');
    expect(describeRule(rule({ kind: 'seasonal', seasonStart: '12-15', seasonEnd: '02-15' }))).toContain('15/12 a 15/02');
    expect(describeRule(rule({ exceptions: ['2027-01-04'] }))).toContain('exceto 04/01/2027');
  });
});

describe('regras de rotina — proposta sem sobreposição e decisões', () => {
  const date = '2027-01-04'; // segunda
  it('propõe bloco livre com origem e ignora o que conflita com a rotina/agenda', () => {
    const livre = rule({ id: 'a', title: 'Alongar', startTime: '07:00', endTime: '07:20' });
    const conflita = rule({ id: 'b', title: 'Estudar', startTime: '08:00', endTime: '09:00' });
    const out = proposeRuleBlocks({
      rules: [livre, conflita], date, decisions: [],
      busy: [{ label: 'Aula', start: 8 * 60 + 30, end: 10 * 60 }],
    });
    expect(out.blocks.map((b) => b.rule.id)).toEqual(['a']);
    expect(out.blocks[0]?.status).toBe('suggested');
    expect(out.blocks[0]?.origin).toBe('Regra: Toda semana: seg, qua, sex');
    expect(out.skipped).toHaveLength(1);
    expect(out.skipped[0]?.reason).toContain('Aula');
  });

  it('duas regras no mesmo horário: a aceita vence e a outra é pulada', () => {
    const a = rule({ id: 'a', title: 'Alongar', startTime: '07:00', endTime: '07:30' });
    const b = rule({ id: 'b', title: 'Meditar', startTime: '07:15', endTime: '07:45' });
    const decisions = setRuleDecision([], 'b', date, 'accepted');
    const out = proposeRuleBlocks({ rules: [a, b], date, decisions, busy: [] });
    expect(out.blocks.map((x) => x.rule.id)).toEqual(['b']);
    expect(out.blocks[0]?.status).toBe('accepted');
    expect(out.skipped[0]?.rule.id).toBe('a');
    expect(out.skipped[0]?.reason).toContain('Meditar');
  });

  it('ajuste pontual muda o horário e pode liberar o bloco original', () => {
    const a = rule({ id: 'a', title: 'Alongar', startTime: '07:00', endTime: '07:30' });
    let decisions = setRuleDecision([], 'a', date, 'adjusted', { startTime: '21:00', endTime: '21:30' });
    decisions = setRuleDecision(decisions, 'a', date, 'adjusted', { startTime: '21:00', endTime: '21:30' });
    expect(decisions).toHaveLength(1);
    const out = proposeRuleBlocks({ rules: [a], date, decisions, busy: [{ label: 'Café', start: 7 * 60, end: 7 * 60 + 30 }] });
    expect(out.blocks).toHaveLength(1);
    expect(out.blocks[0]?.status).toBe('adjusted');
    expect(out.blocks[0]?.startMin).toBe(21 * 60);
    expect(out.blocks[0]?.baseStartMin).toBe(7 * 60);
    expect(() => setRuleDecision([], 'a', date, 'adjusted', { startTime: '22:00', endTime: '21:00' })).toThrow();
  });

  it('ignorar tira do dia sem apagar a regra; desfazer volta a sugerir', () => {
    const a = rule({ id: 'a' });
    const decisions = setRuleDecision([], 'a', date, 'ignored');
    const out = proposeRuleBlocks({ rules: [a], date, decisions, busy: [] });
    expect(out.blocks).toHaveLength(0);
    expect(out.ignored).toHaveLength(1);
    expect(out.ignored[0]?.decision.status).toBe('ignored');
    const undone = removeRuleDecision(decisions, 'a', date);
    expect(proposeRuleBlocks({ rules: [a], date, decisions: undone, busy: [] }).blocks[0]?.status).toBe('suggested');
  });

  it('persiste decisões válidas e descarta ajuste sem horário', () => {
    const raw = serializeRuleDecisions([
      { ruleId: 'a', date, status: 'accepted', startTime: null, endTime: null, updatedAt: 'x' },
      { ruleId: 'b', date, status: 'adjusted', startTime: '', endTime: '09:00', updatedAt: 'x' },
      { ruleId: 'c', date: 'data-ruim', status: 'ignored', startTime: null, endTime: null, updatedAt: 'x' },
    ]);
    expect(parseRuleDecisions(raw).map((d) => d.ruleId)).toEqual(['a']);
    expect(parseRuleDecisions('nada')).toEqual([]);
  });

  it('converte só blocos aceitos/ajustados em rotinas virtuais para a carga do dia', () => {
    const a = rule({ id: 'a', title: 'Alongar', startTime: '07:00', endTime: '07:20' });
    const b = rule({ id: 'b', title: 'Meditar', startTime: '21:00', endTime: '21:30' });
    const decisions = setRuleDecision([], 'a', date, 'accepted');
    const out = proposeRuleBlocks({ rules: [a, b], date, decisions, busy: [] });
    const pseudo = ruleBlocksToPseudoRoutines(out.blocks);
    expect(pseudo).toHaveLength(1);
    expect(pseudo[0]?.id).toBe('rule:a');
    expect(pseudo[0]?.activities[0]?.startTime).toBe('07:00');
    expect(pseudo[0]?.title).toContain('Alongar');
  });
});
