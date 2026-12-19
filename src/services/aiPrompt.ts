import type { BackupEnvelope } from './backup';
import { EXCHANGE_FORMAT, EXCHANGE_VERSION } from './dataTransfer';

/**
 * Dicionário das tabelas do banco local (formato do backup completo).
 * Usado no prompt que pede à IA um JSON completo com todas as áreas do app.
 */
export const BACKUP_TABLE_DOCS: Record<string, string> = {
  settings: 'key (PK), value (texto), updated_at — preferências: theme, accent_color, day_start, sleep_time, academic_min_grade, attendance_min_percent, user_name, notifications_enabled, sound_enabled, vibration_enabled, auto_done_enabled, auto_done_after_minutes, life_mode, nav_hidden, nav_sections_collapsed, dash_layout, glowup_*',
  routines: 'id, title, description, days_of_week (JSON [0..6], 0=domingo), color, active (0/1), created_at, updated_at',
  routine_activities: 'id, routine_id (FK routines), title, start_time (HH:mm), end_time (HH:mm), kind (focus|study|meal|exercise|rest|custom), notes, sort_order, created_at, updated_at',
  routine_logs: 'id, routine_id (FK), activity_id (FK routine_activities), date (AAAA-MM-DD), status (done|skipped|postponed), moved_to_time (HH:mm|null), created_at, updated_at — único por (activity_id, date)',
  plan_blocks: 'id, date, start_time, end_time, title, kind (task|assignment|habit|custom|break), ref_id, detail, done (0/1), created_at, updated_at — blocos gerados/planejados do dia',
  tasks: 'id, title, description, due_date (AAAA-MM-DD|null), due_time (HH:mm|null), priority (low|medium|high|urgent), category (school|study|home|personal|workout|other), status (pending|in_progress|completed|postponed|cancelled), repeat_rule (none|daily|weekly|monthly|weekdays|custom), repeat_days (JSON [0..6]|null), reminder_minutes, estimated_minutes, preferred_time (HH:mm|null), available_days (JSON [0..6]|null), flexibility (fixed|flexible), project_id (FK projects|null), original_due_date, postpone_count (0/1), completed_at, created_at, updated_at',
  subtasks: 'id, task_id (FK tasks), title, completed (0/1), sort_order, created_at, updated_at',
  events: 'id, title, description, type (class|exam|assignment|appointment|workout|personal|other), start_date, start_time, end_date, end_time, location, related_subject_id (FK subjects|null), created_at, updated_at',
  subjects: 'id, name, teacher_name, description, color, period (ex.: "1º ano" ou "2026.1"), workload_hours, status (active|...), min_grade, created_at, updated_at',
  grading_rules: 'id, subject_id (FK subjects), name, formula_type (weighted|arithmetic|sum|custom), formula_text, passing_grade, created_at, updated_at',
  grades: 'id, subject_id (FK subjects), name, score (0–10|null = ainda não avaliada), max_score (padrão 10), weight, date, unit ("1ª Unidade"|"2ª Unidade"|"3ª Unidade"|""), type (prova|trabalho|atividade|...), notes, created_at, updated_at',
  attendance: 'id, subject_id (FK subjects), date, status (present|absent|justified), notes, created_at, updated_at',
  subject_materials: 'id, subject_id (FK subjects), title, content, kind (note|link|summary|material), created_at, updated_at',
  assignments: 'id, subject_id (FK subjects|null), title, description, teacher_name, due_date, priority (low|medium|high|urgent), status (not_started|in_progress|waiting|review|completed|delivered), notes, created_at, updated_at',
  assignment_steps: 'id, assignment_id (FK assignments), title, completed (0/1), sort_order, created_at, updated_at',
  habits: 'id, name, category, time (HH:mm|null), weekdays (JSON [0..6]|null), frequency (daily|weekly), target_count, reminder_enabled (0/1), active (0/1), created_at, updated_at',
  habit_logs: 'id, habit_id (FK habits), date, completed (0/1), notes, created_at, updated_at',
  alarms: 'id, label, time (HH:mm), weekdays (JSON [0..6]|null = uma vez), enabled (0/1), vibrate (0/1), sound, snooze_minutes, next_trigger_at, created_at, updated_at',
  notes: 'id, title, content, category (personal|school|study|...), tags (JSON string[]), pinned (0/1), created_at, updated_at',
  workouts: 'id, name, weekday (0..6|null), notes, active (0/1), created_at, updated_at',
  exercises: 'id, workout_id (FK workouts), name, muscle_group, sets_count, reps, weight, rest_seconds, notes, sort_order, created_at, updated_at',
  workout_logs: 'id, workout_id (FK workouts|null), date, duration_minutes, notes, created_at, updated_at',
  projects: 'id, name, description, objective, status (active|paused|done), due_date, color, created_at, updated_at',
  project_steps: 'id, project_id (FK projects), title, completed (0/1), sort_order, created_at, updated_at',
  project_notes: 'id, project_id (FK projects), content, created_at, updated_at',
  inbox_items: 'id, content, kind (idea|reminder|task|event|note|problem), status (pending|processed|archived), processed_to, created_at, updated_at',
  fixed_blocks: 'id, title, kind (class|commute|commitment|rest|unavailable|custom), weekdays (JSON [0..6]), start_time (HH:mm), end_time (HH:mm), location, subject_id (FK subjects|null), active (0/1), created_at, updated_at — bloqueios fixos de horário, nunca tarefas',
  activity_log: 'id, entity, entity_id, action, summary, created_at — histórico gerado pelo app',
  finance_transactions: 'id, type (income|expense), amount, category (mesada|presentes|trabalhos|outros para receita; alimentacao|transporte|lazer|tecnologia|vestuario|saude|educacao|outros para despesa), description, date, method (pix|dinheiro|debito|credito|outro), notes, created_at',
  finance_budgets: 'id (= categoria de despesa), monthly_limit, updated_at',
  finance_goals: 'id, name, target, saved, deadline (AAAA-MM-DD|null), notes, created_at, updated_at',
  learning_tracks: 'id, title, area (ex.: Programação), status (planned|active|done), notes, created_at, updated_at',
  learning_steps: 'id, track_id (FK learning_tracks), title, completed (0/1), sort_order, created_at',
  learning_sessions: 'id, track_id (FK learning_tracks|null), minutes, date, notes, created_at',
  skills: 'id, name, level (1–5), notes, created_at, updated_at',
  leisure_items: 'id, title, kind (jogo|filme|serie|livro|lugar|atividade|experiencia), status (wishlist|doing|done), rating (1–5|null), notes, link, created_at, updated_at',
  journal_entries: 'id, date, mood (tranquilo|feliz|animado|neutro|ansioso|cansado|triste|irritado|...), energy (1–5), content, created_at, updated_at',
};

export const FULL_BACKUP_PROMPT_RULES = `Você vai me ajudar a organizar minha vida toda no aplicativo "Central de Rotina". Eu vou te enviar um backup completo (todas as tabelas e todos os registros atuais) e um pedido. Responda APENAS com um único JSON válido (sem texto fora do JSON, sem comentários, sem markdown obrigatório), no formato de backup completo do app, pronto para eu restaurar em Dados & IA > Backup completo.

FORMATO DA RESPOSTA (obrigatório):
{
  "format": "${EXCHANGE_FORMAT}",
  "version": ${EXCHANGE_VERSION},
  "type": "full_backup",
  "exportedAt": "data-hora ISO",
  "source": "central-de-rotina",
  "data": { "tables": { "nome_da_tabela": [ { "coluna": "valor" } ] } }
}

REGRAS:
- Inclua TODAS as tabelas que vierem no backup recebido, mesmo que algumas fiquem vazias ([]), e preserve os registros que não têm relação com o pedido.
- Preserve exatamente os "id" existentes e todos os relacionamentos (task_id, subject_id, project_id, routine_id, activity_id, track_id, assignee etc.). Nunca invente um id que já existe.
- Ao criar registros novos, gere ids únicos e legíveis (ex.: "ia-<área>-<slug>-<número>") e preencha created_at/updated_at com data-hora ISO.
- Datas: AAAA-MM-DD. Horários: HH:mm (24h). Dias da semana em JSON: [0..6], 0=domingo … 6=sábado. Booleanos: 1 ou 0. Listas JSON (tags, repeat_days, weekdays, days_of_week, available_days) são gravadas como TEXTO JSON dentro da coluna, ex.: "[1,3,5]".
- Notas escolares seguem o padrão SUAP/IFBA: 3 unidades, normalmente 3 avaliações de 10 por unidade. Nunca invente nota: se ainda não foi avaliada, score = null.
- fixed_blocks são bloqueios fixos de horário (aulas, ônibus, igreja, indisponível): nunca os transforme em tarefas. O planejador não agenda nada nesses horários.
- Nunca apague dados sem eu pedir explicitamente. Não duplique tarefas: tasks com project_id continuam sendo as mesmas tarefas da lista geral (não crie tarefa separada para projeto).
- Finanças são manuais: não invente transações bancárias. Hábitos e treinos não devem gerar cobrança ou aumento automático de intensidade.
- A restauração desse JSON substitui todos os dados do app; por isso ele precisa vir completo e consistente.
- Se faltar algum dado para cumprir o pedido, use null/omita o campo opcional em vez de inventar.

DICIONÁRIO DAS TABELAS (colunas e valores aceitos):
${Object.entries(BACKUP_TABLE_DOCS).map(([table, doc]) => `- ${table}: ${doc}`).join('\n')}`;

export const FULL_AI_PROMPT_INTRO = `Prompt para IA — Central de Rotina (todas as áreas)

Copie o texto abaixo em um arquivo .txt ou cole direto no ChatGPT/Claude/Gemini junto com o pedido. O prompt já inclui o seu backup completo atual (todas as tabelas do app) e as instruções para a IA devolver um JSON completo, no mesmo formato, para você restaurar em Dados & IA > Backup completo.`;

/**
 * Monta o prompt completo (todas as áreas) com o backup atual embutido.
 * A resposta pedida à IA é um backup completo restaurável.
 */
export function buildFullBackupAIPrompt(backup: BackupEnvelope, request: string): string {
  const tables = backup.data.tables;
  const counts = Object.entries(tables)
    .map(([table, rows]) => `${table}: ${Array.isArray(rows) ? rows.length : 0}`)
    .join(', ');
  return [
    FULL_BACKUP_PROMPT_RULES,
    '',
    `RESUMO DAS TABELAS ATUAIS (${counts}):`,
    'MEU BACKUP COMPLETO ATUAL (não apague nada sem eu pedir):',
    '```json',
    JSON.stringify(backup, null, 2),
    '```',
    '',
    request.trim()
      ? `MEU PEDIDO: ${request.trim()}`
      : 'MEU PEDIDO: Organize e complete todas as áreas da minha vida no app com base no backup acima, devolvendo o backup completo e atualizado no formato indicado.',
    '',
    'LEMBRE: devolva SOMENTE o JSON final, com "format": "central-rotina", "version": 1, "type": "full_backup" e "data": { "tables": { ...todas as tabelas... } }.',
  ].join('\n');
}
