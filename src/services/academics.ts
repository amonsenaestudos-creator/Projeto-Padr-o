import { db } from '@/database/database';
import { createId, nowIso } from '@/utils/date';
import type { Subject, SubjectWithData, GradeRow, AttendanceRow, GradingRule, FormulaType } from '@/types';

export interface SubjectInput {
  name: string;
  teacherName?: string;
  description?: string;
  period?: string;
  workloadHours?: number | null;
  color?: string;
  formulaType?: FormulaType;
  formulaText?: string;
  minGrade?: number;
}

export interface GradeInput {
  name: string;
  score: number | null;
  maxScore: number;
  weight: number;
  date?: string | null;
  unit?: string;
  type?: string;
  notes?: string;
}

const mapSubject = (r: any): Subject => ({
  id: String(r.id), name: String(r.name), teacherName: String(r.teacher_name ?? ''), description: String(r.description ?? ''),
  color: String(r.color ?? '#63b995'), period: String(r.period ?? ''), workloadHours: r.workload_hours == null ? null : Number(r.workload_hours),
  status: (r.status ?? 'active') as Subject['status'], minGrade: Number(r.min_grade ?? 6), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

const mapRule = (r: any): GradingRule => ({
  id: String(r.id), subjectId: String(r.subject_id), name: String(r.name), formulaType: (r.formula_type ?? 'weighted') as FormulaType,
  formulaText: String(r.formula_text ?? ''), passingGrade: Number(r.passing_grade ?? 6),
});

const mapGrade = (r: any): GradeRow => ({
  id: String(r.id), subjectId: String(r.subject_id), name: String(r.name), score: r.score == null ? null : Number(r.score),
  maxScore: Number(r.max_score ?? 10), weight: Number(r.weight ?? 1), date: r.date ?? null, unit: String(r.unit ?? ''),
  type: String(r.type ?? 'prova'), notes: String(r.notes ?? ''), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

const mapAttendance = (r: any): AttendanceRow => ({
  id: String(r.id), subjectId: String(r.subject_id), date: String(r.date), status: r.status as AttendanceRow['status'],
  notes: String(r.notes ?? ''), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

export async function listSubjects(): Promise<SubjectWithData[]> {
  const subjects = await db.query<any>('SELECT * FROM subjects ORDER BY status ASC, name COLLATE NOCASE ASC');
  const rules = await db.query<any>('SELECT * FROM grading_rules');
  const grades = await db.query<any>('SELECT * FROM grades ORDER BY date ASC, created_at ASC');
  const attendance = await db.query<any>('SELECT * FROM attendance ORDER BY date DESC, created_at DESC');
  const ruleBy = new Map(rules.map((r) => [String(r.subject_id), mapRule(r)]));
  const gradeBy = new Map<string, GradeRow[]>();
  for (const g of grades.map(mapGrade)) { const arr = gradeBy.get(g.subjectId) ?? []; arr.push(g); gradeBy.set(g.subjectId, arr); }
  const attBy = new Map<string, AttendanceRow[]>();
  for (const a of attendance.map(mapAttendance)) { const arr = attBy.get(a.subjectId) ?? []; arr.push(a); attBy.set(a.subjectId, arr); }
  return subjects.map((r) => {
    const s = mapSubject(r);
    const rule = ruleBy.get(s.id) ?? null;
    return { ...s, rule, grades: gradeBy.get(s.id) ?? [], attendance: attBy.get(s.id) ?? [] };
  });
}

export async function createSubject(input: SubjectInput): Promise<void> {
  const id = createId(); const ts = nowIso();
  const min = input.minGrade ?? 6;
  await db.run(
    `INSERT INTO subjects (id, name, teacher_name, description, color, period, workload_hours, status, min_grade, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
    [id, input.name.trim(), input.teacherName?.trim() ?? '', input.description?.trim() ?? '', input.color ?? '#63b995',
     input.period?.trim() ?? '', input.workloadHours ?? null, min, ts, ts],
  );
  await db.run(
    `INSERT INTO grading_rules (id, subject_id, name, formula_type, formula_text, passing_grade, created_at, updated_at)
     VALUES (?, ?, 'Regra da disciplina', ?, ?, ?, ?, ?)`,
    [createId(), id, input.formulaType ?? 'weighted', input.formulaText?.trim() ?? '', min, ts, ts],
  );
}

export async function updateSubject(id: string, input: SubjectInput): Promise<void> {
  const ts = nowIso(); const min = input.minGrade ?? 6;
  await db.run(
    `UPDATE subjects SET name = ?, teacher_name = ?, description = ?, color = ?, period = ?, workload_hours = ?, min_grade = ?, updated_at = ? WHERE id = ?`,
    [input.name.trim(), input.teacherName?.trim() ?? '', input.description?.trim() ?? '', input.color ?? '#63b995',
     input.period?.trim() ?? '', input.workloadHours ?? null, min, ts, id],
  );
  const existing = await db.query<any>('SELECT id FROM grading_rules WHERE subject_id = ? LIMIT 1', [id]);
  if (existing[0]) {
    await db.run('UPDATE grading_rules SET formula_type = ?, formula_text = ?, passing_grade = ?, updated_at = ? WHERE subject_id = ?',
      [input.formulaType ?? 'weighted', input.formulaText?.trim() ?? '', min, ts, id]);
  } else {
    await db.run('INSERT INTO grading_rules (id, subject_id, name, formula_type, formula_text, passing_grade, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [createId(), id, 'Regra da disciplina', input.formulaType ?? 'weighted', input.formulaText?.trim() ?? '', min, ts, ts]);
  }
}

export async function deleteSubject(id: string): Promise<void> {
  await db.run('DELETE FROM subjects WHERE id = ?', [id]);
}

export async function addGrade(subjectId: string, input: GradeInput): Promise<void> {
  const ts = nowIso();
  await db.run(
    `INSERT INTO grades (id, subject_id, name, score, max_score, weight, date, unit, type, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [createId(), subjectId, input.name.trim(), input.score, input.maxScore || 10, input.weight || 1,
     input.date || null, input.unit?.trim() ?? '', input.type ?? 'prova', input.notes?.trim() ?? '', ts, ts],
  );
}

export async function deleteGrade(id: string): Promise<void> {
  await db.run('DELETE FROM grades WHERE id = ?', [id]);
}

export async function addAttendance(subjectId: string, date: string, status: AttendanceRow['status'], notes = ''): Promise<void> {
  const ts = nowIso();
  await db.run(
    'INSERT INTO attendance (id, subject_id, date, status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [createId(), subjectId, date, status, notes, ts, ts],
  );
}

export function computeAverage(subject: SubjectWithData): { value: number | null; label: string } {
  const graded = subject.grades.filter((g) => g.score !== null);
  if (graded.length === 0) return { value: null, label: '—' };
  const type = subject.rule?.formulaType ?? 'weighted';
  const pct = (g: GradeRow) => ((g.score ?? 0) / (g.maxScore || 1)) * 10;

  if (type === 'sum') {
    const sum = graded.reduce((s, g) => s + (g.score ?? 0), 0);
    const max = graded.reduce((s, g) => s + g.maxScore, 0);
    return { value: max > 0 ? (sum / max) * 10 : null, label: `${sum.toFixed(1)} / ${max.toFixed(0)} pts` };
  }
  if (type === 'arithmetic') {
    const avg = graded.reduce((s, g) => s + pct(g), 0) / graded.length;
    return { value: avg, label: avg.toFixed(1) };
  }
  if (type === 'custom') {
    const exprRaw = (subject.rule?.formulaText ?? '').replace(/,/g, '.');
    const vals = graded.map(pct);
    const expr = exprRaw.replace(/\bn(\d+)\b/g, (_, i) => String(vals[Number(i) - 1] ?? 0));
    if (expr && /^[0-9+\-*/().\s]+$/.test(expr)) {
      try {
        // Formula digitada pelo usuário; caracteres já restritos a números e operadores.
        const v = Function(`"use strict";return (${expr})`)();
        if (typeof v === 'number' && Number.isFinite(v)) return { value: v, label: v.toFixed(1) };
      } catch { /* cai abaixo */ }
    }
    return { value: null, label: 'Fórmula inválida' };
  }
  const totalW = graded.reduce((s, g) => s + (g.weight || 1), 0) || 1;
  const avg = graded.reduce((s, g) => s + pct(g) * (g.weight || 1), 0) / totalW;
  return { value: avg, label: avg.toFixed(1) };
}

export function computeAttendance(subject: SubjectWithData): { pct: number | null; present: number; absent: number; justified: number } {
  const present = subject.attendance.filter((a) => a.status === 'present').length;
  const absent = subject.attendance.filter((a) => a.status === 'absent').length;
  const justified = subject.attendance.filter((a) => a.status === 'justified').length;
  const base = present + absent;
  return { pct: base > 0 ? Math.round((present / base) * 100) : null, present, absent, justified };
}

export function academicStatus(avg: number | null, minGrade: number): 'ok' | 'attention' | 'urgent' | 'insufficient' {
  if (avg === null) return 'insufficient';
  if (avg >= minGrade) return 'ok';
  if (avg >= minGrade - 1) return 'attention';
  return 'urgent';
}
