import type { BackupEnvelope } from './backup';
import { EXCHANGE_FORMAT, EXCHANGE_VERSION } from './dataTransfer';

/**
 * Dicionário das tabelas do banco local (formato do backup completo).
 * Usado no prompt que pede à IA um JSON completo com todas as áreas do app.
 */
export const BACKUP_TABLE_DOCS: Record<string, string> = {
  settings: 'key (PK), value (texto), updated_at, preferências: theme, accent_color, day_start, sleep_time, academic_min_grade, attendance_min_percent, user_name, workspace_name, assistant_name, ui_bg, ui_density, ui_style, greeting_tone, user_avatar, notifications_enabled, sound_enabled, vibration_enabled, auto_done_enabled, auto_done_after_minutes, life_mode, nav_hidden, nav_sections_collapsed, dash_layout, home_style, game_records, glowup_*',
  routines: 'id, title, description, days_of_week (JSON [0..6], 0=domingo), color, active (0/1), created_at, updated_at',
  routine_activities: 'id, routine_id (FK routines), title, start_time (HH:mm), end_time (HH:mm), kind (focus|study|meal|exercise|rest|custom), notes, sort_order, created_at, updated_at',
  routine_logs: 'id, routine_id (FK), activity_id (FK routine_activities), date (AAAA-MM-DD), status (done|skipped|postponed), moved_to_time (HH:mm|null), created_at, updated_at, único por (activity_id, date)',
  plan_blocks: 'id, date, start_time, end_time, title, kind (task|assignment|habit|custom|break), ref_id, detail, done (0/1), created_at, updated_at, blocos gerados/planejados do dia',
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
  fixed_blocks: 'id, title, kind (class|commute|commitment|rest|unavailable|custom), weekdays (JSON [0..6]), start_time (HH:mm), end_time (HH:mm), location, subject_id (FK subjects|null), active (0/1), created_at, updated_at, bloqueios fixos de horário, nunca tarefas',
  activity_log: 'id, entity, entity_id, action, summary, created_at, histórico gerado pelo app',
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

export const FULL_BACKUP_PROMPT_RULES = `Você vai me ajudar a organizar minha vida toda no aplicativo "ORBE" (Sua vida, conectada.). Eu vou te enviar um backup completo (todas as tabelas e todos os registros atuais) e um pedido. Responda APENAS com um único JSON válido (sem texto fora do JSON, sem comentários, sem markdown obrigatório), no formato de backup completo do app, pronto para eu restaurar em Dados & IA > Backup completo.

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

export const FULL_AI_PROMPT_INTRO = `Prompt para IA, ORBE (todas as áreas)

Copie o texto abaixo em um arquivo .txt ou cole direto no ChatGPT/Claude/Gemini junto com o pedido. O prompt já inclui o seu backup completo atual (todas as tabelas do app) e as instruções para a IA devolver um JSON completo, no mesmo formato, para você restaurar em Dados & IA > Backup completo.`;

/** Perfil real usado para a IA gerar dados coerentes com a rotina do usuário. */
export const GENERATION_PROFILE = `PERFIL DO DONO DO APP (use como base para gerar os dados):
- 15 anos, estudante do IFBA Campus Camaçari (ensino médio integrado), atualmente em férias (dezembro/2026). Vai cursar o 2º ano em 2027.
- Rotina em período letivo: acorda ~05:00, sai de casa 05:50, chega ao IFBA ~07:00, aulas terminam 12:40, chega em casa ~14:00 (quarta-feira ~16:00). Dorme ~21:30.
- Domingo: igreja das 09:00 às 12:00.
- Férias: rotina flexível, com programação, projetos, saúde, organização, leitura e lazer.
- Estuda programação (HTML, CSS, JavaScript, TypeScript, React), tem projetos pessoais (Central de Rotina e Pegasus XYZ, projeto de história) e quer treinar em casa 3x por semana (segunda, quarta e sexta).
- Quer acompanhar notas/frequência, trabalhos, hábitos, sono, finanças básicas, leitura/lazer e tempo livre sem sobrecarga.
- Períodos acadêmicos: manter o 1º ano de 2026 e cadastrar o 2º ano de 2027 sem apagar o anterior.`;

export const GENERATION_MINIMUMS = `METAS MÍNIMAS DE DADOS (gere pelo menos isso em cada tabela; se o backup já tiver mais, preserve):
- settings: todas as chaves listadas no dicionário (mínimo 15), com theme "dark", accent_color "#34d399", day_start "05:00", sleep_time "21:30", academic_min_grade "6", attendance_min_percent "75", auto_done_enabled "true", auto_done_after_minutes "180", life_mode "ferias".
- subjects: 8 disciplinas do 2º ano (2027) + 6 do 1º ano (2026); grading_rules: 1 por disciplina; grades: 9 notas por disciplina do 2º ano (3 unidades × 3 avaliações) e 9 por disciplina do 1º ano; attendance: 10 registros por disciplina; subject_materials: 2 por disciplina.
- tasks: 30 tarefas variadas (escola, estudo, casa, pessoal, treino, outros), com prazos entre dez/2026 e mar/2027, algumas concluídas, algumas atrasadas, 5 recorrentes (daily/weekdays/weekly/custom) e 8 vinculadas a projetos; subtasks: 20 no total.
- projects: 5 (Central de Rotina, Pegasus XYZ, portfólio de programação, organização financeira, estudos para o 2º ano); project_steps: 5 por projeto; project_notes: 1–2 por projeto.
- routines: 2 (Dias de aula e Férias), routine_activities: pelo menos 8 na de aula e 6 na de férias; routine_logs: 20 registros recentes.
- fixed_blocks: 7 (aulas, saída, volta normal, volta de quarta, igreja, sono noturno, sono madrugada).
- events: 20 (aulas, provas, trabalhos, compromissos, treinos, igreja, lazer).
- assignments: 8 trabalhos com assignment_steps (3 por trabalho), prazos e status variados.
- habits: 8 hábitos (sono, água, leitura, programação, exercício, skincare, organização, gratidão), habit_logs: pelo menos 15 dias por hábito.
- workouts: 3 treinos (A/B/C) com 5 exercícios cada; workout_logs: 12 sessões.
- notes: 10 anotações com tags; alarms: 3 alarmes; inbox_items: 8 itens; plan_blocks: 20 blocos; activity_log: 20 registros.
- finance_transactions: 25 movimentações manuais (mesada, gastos com transporte, alimentação, lazer, tecnologia); finance_budgets: 6 categorias; finance_goals: 4 metas (fone, notebook, curso, reserva).
- learning_tracks: 3 trilhas (Programação web, TypeScript/React, História/Pegasus XYZ); learning_steps: 5 por trilha; learning_sessions: 20 sessões com minutos; skills: 8 habilidades com nível 1–5.
- leisure_items: 12 itens (jogos, filmes, séries, livros, lugares, atividades) com status e notas.
- journal_entries: 14 registros diários com humor, energia 1–5 e texto curto.`;

export const FULL_GENERATION_PROMPT_RULES = `Você é meu gerador de dados pessoais. Sua tarefa é GERAR ABSOLUTAMENTE TODOS OS DADOS do aplicativo "ORBE" (Sua vida, conectada.), preenchendo TODAS as tabelas com informações realistas, coerentes e interligadas, não apenas organizar o que já existe.

${GENERATION_PROFILE}

${GENERATION_MINIMUMS}

FORMATO DA RESPOSTA (obrigatório):
{
  "format": "${EXCHANGE_FORMAT}",
  "version": ${EXCHANGE_VERSION},
  "type": "full_backup",
  "exportedAt": "data-hora ISO",
  "source": "central-de-rotina",
  "data": { "tables": { "nome_da_tabela": [ { "coluna": "valor" } ] } }
}

REGRAS DE GERAÇÃO (têm prioridade sobre qualquer regra de "não inventar"):
- Gere registros para TODAS as tabelas do dicionário. Nenhuma tabela pode ficar vazia, exceto se for realmente impossível; nesse caso inclua ao menos 1 registro coerente.
- Estes dados são um ponto de partida de exemplo/planejamento, não informação oficial do SUAP. Onde houver campo "notes", você pode indicar "exemplo gerado para planejamento" quando fizer sentido (sem poluir todos os registros).
- Preserve os registros e ids que já existirem no backup recebido; complete e enriqueça ao redor deles. Se o backup estiver vazio, crie tudo do zero.
- Todos os ids devem ser únicos e legíveis (ex.: "ia-task-001", "ia-sub-001", "ia-proj-001"). Todos os relacionamentos devem apontar para ids existentes: task_id, subject_id, project_id, routine_id, activity_id, assignment_id, track_id, related_subject_id, ref_id, etc.
- Datas: AAAA-MM-DD. Horários: HH:mm (24h). Booleanos: 1 ou 0. Listas (tags, repeat_days, weekdays, days_of_week, available_days) são gravadas como TEXTO JSON, ex.: "[1,3,5]".
- Use como "hoje" a data 2026-12-18 (férias). Distribua prazos, eventos, notas e registros entre 2026-02 e 2027-06, com foco em dez/2026–mar/2027.
- Notas escolares: 3 unidades, 3 avaliações de 10 por unidade; preencha scores plausíveis entre 6 e 10 nas avaliações já ocorridas, e use null nas futuras. Não deixe todas as notas iguais; crie variação realista. Inclua avaliações do tipo prova, trabalho e atividade.
- Disciplinas do 2º ano (2027): Língua Portuguesa, Matemática, Física, Química, Biologia, História, Geografia, Filosofia/Sociologia e Inglês/Técnico, adapte nomes ao IFBA. Professores com nomes fictícios.
- Finanças: transações MANUAIS de exemplo (mesada, presentes, pequenos trabalhos; gastos com transporte, alimentação, lazer, tecnologia). Não há banco conectado; o saldo é calculado. Orçamentos por categoria e metas com valores plausíveis para um estudante.
- fixed_blocks são bloqueios fixos de horário (aulas, ônibus, igreja, indisponível, sono): NUNCA os transforme em tarefas. Use exatamente a rotina do perfil.
- Tarefas de projeto continuam sendo as mesmas tarefas da lista geral (tasks.project_id), sem duplicar. Hábitos e treinos sem cobrança e sem aumento automático de intensidade.
- settings deve conter todas as chaves do dicionário com valores válidos, inclusive nav_hidden "[]", nav_sections_collapsed "[]" e dash_layout com order/hidden vazios.
- Antes de responder, confira: todas as tabelas do dicionário existem no JSON? todos os ids referenciados existem? nenhuma tabela ficou vazia? as datas e horários estão no formato certo? os 3 períodos/unidades escolares estão coerentes?
- A restauração desse JSON substitui todos os dados do app. Por isso ele precisa vir completo, consistente e sem texto fora do JSON.
- Não use markdown, comentários, campos extras desconhecidos ou tabelas fora do dicionário.

DICIONÁRIO DAS TABELAS (colunas e valores aceitos):
${Object.entries(BACKUP_TABLE_DOCS).map(([table, doc]) => `- ${table}: ${doc}`).join('\n')}`;

export const AI_EVERYTHING_PROMPT_INTRO = `Prompt mestre, gerar TUDO com IA

Este prompt pede à IA para criar absolutamente todos os dados de todas as áreas do app (estudos, tarefas, projetos, rotinas, bloqueios, hábitos, treinos, finanças, desenvolvimento, lazer, diário, caixa de entrada, plano, alarmes, anotações, histórico e preferências), usando o perfil e a rotina reais como base. A resposta é um backup completo restaurável. Revise antes de restaurar: a restauração substitui os dados atuais.`;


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

/**
 * Prompt mestre "gerar tudo": pede à IA um backup completo com TODAS as tabelas
 * preenchidas a partir do perfil/rotina, preservando o que já existir.
 */
export function buildFullGenerationAIPrompt(backup: BackupEnvelope, request: string): string {
  const tables = backup.data.tables;
  const counts = Object.entries(tables)
    .map(([table, rows]) => `${table}: ${Array.isArray(rows) ? rows.length : 0}`)
    .join(', ');
  return [
    FULL_GENERATION_PROMPT_RULES,
    '',
    `RESUMO DO BACKUP ATUAL (${counts}). Se alguma tabela estiver vazia, gere os registros; se já tiver dados, preserve e complete:`,
    '```json',
    JSON.stringify(backup, null, 2),
    '```',
    '',
    request.trim()
      ? `MEU PEDIDO ADICIONAL: ${request.trim()}`
      : 'MEU PEDIDO: Gere absolutamente todos os dados de todas as áreas do app, preenchendo todas as tabelas com dados realistas e interligados, usando meu perfil e minha rotina como base. Não deixe nenhuma área vazia.',
    '',
    'LEMBRE: devolva SOMENTE o JSON final, com "format": "central-rotina", "version": 1, "type": "full_backup" e "data": { "tables": { ...todas as tabelas preenchidas... } }. Sem texto fora do JSON.',
  ].join('\n');
}
