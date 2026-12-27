export const DB_NAME = 'central_rotina';
export const DB_VERSION = 1;
export const DB_STORAGE_KEY = 'central_rotina_sqlite_v1';

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  teacher_name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3b82f6',
  period TEXT NOT NULL DEFAULT '',
  workload_hours INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  min_grade REAL NOT NULL DEFAULT 6,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS grading_rules (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  name TEXT NOT NULL,
  formula_type TEXT NOT NULL DEFAULT 'weighted', -- arithmetic | weighted | sum | custom
  formula_text TEXT,
  passing_grade REAL NOT NULL DEFAULT 6,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS grades (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  name TEXT NOT NULL,
  score REAL,
  max_score REAL NOT NULL DEFAULT 10,
  weight REAL NOT NULL DEFAULT 1,
  date TEXT,
  unit TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'prova',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  due_time TEXT,
  priority TEXT NOT NULL DEFAULT 'medium',
  category TEXT NOT NULL DEFAULT 'personal',
  status TEXT NOT NULL DEFAULT 'pending',
  repeat_rule TEXT NOT NULL DEFAULT 'none',
  repeat_days TEXT,
  reminder_minutes INTEGER,
  estimated_minutes INTEGER,
  preferred_time TEXT,
  available_days TEXT,
  flexibility TEXT NOT NULL DEFAULT 'flexible',
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subtasks (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'personal',
  start_date TEXT NOT NULL,
  start_time TEXT,
  end_date TEXT,
  end_time TEXT,
  location TEXT NOT NULL DEFAULT '',
  related_subject_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(related_subject_id) REFERENCES subjects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  subject_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  teacher_name TEXT NOT NULL DEFAULT '',
  due_date TEXT,
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'not_started',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS assignment_steps (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(assignment_id) REFERENCES assignments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'personal',
  time TEXT,
  weekdays TEXT,
  frequency TEXT NOT NULL DEFAULT 'daily',
  target_count INTEGER NOT NULL DEFAULT 1,
  reminder_enabled INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL,
  date TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(habit_id, date),
  FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alarms (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  time TEXT NOT NULL,
  weekdays TEXT,
  on_date TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  vibrate INTEGER NOT NULL DEFAULT 1,
  sound TEXT NOT NULL DEFAULT 'default',
  snooze_minutes INTEGER NOT NULL DEFAULT 10,
  next_trigger_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'personal',
  tags TEXT NOT NULL DEFAULT '[]',
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  weekday INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL DEFAULT '',
  sets_count INTEGER NOT NULL DEFAULT 3,
  reps TEXT NOT NULL DEFAULT '',
  weight TEXT NOT NULL DEFAULT '',
  rest_seconds INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(workout_id) REFERENCES workouts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS workout_logs (
  id TEXT PRIMARY KEY,
  workout_id TEXT,
  date TEXT NOT NULL,
  duration_minutes INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(workout_id) REFERENCES workouts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL, -- present | absent | justified
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS plan_blocks (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'task', -- task | assignment | habit | custom | break
  ref_id TEXT,
  detail TEXT NOT NULL DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  days_of_week TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]', -- JSON: 0=domingo ... 6=sábado
  color TEXT NOT NULL DEFAULT 'sage',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routine_activities (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  title TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'custom', -- focus | study | meal | exercise | rest | custom
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(routine_id) REFERENCES routines(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS routine_logs (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  activity_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL, -- done | skipped | postponed
  moved_to_time TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(activity_id, date),
  FOREIGN KEY(routine_id) REFERENCES routines(id) ON DELETE CASCADE,
  FOREIGN KEY(activity_id) REFERENCES routine_activities(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_routine_activities_routine ON routine_activities(routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_logs_date ON routine_logs(date);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_plan_blocks_date ON plan_blocks(date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_events_start_date ON events(start_date);
CREATE INDEX IF NOT EXISTS idx_assignments_due_date ON assignments(due_date);
CREATE INDEX IF NOT EXISTS idx_grades_subject ON grades(subject_id);
CREATE INDEX IF NOT EXISTS idx_habit_logs_date ON habit_logs(date);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active', -- active | paused | done
  due_date TEXT,
  color TEXT NOT NULL DEFAULT 'sage',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_steps (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS project_notes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inbox_items (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'idea', -- idea | reminder | task | event | note | problem
  status TEXT NOT NULL DEFAULT 'pending', -- pending | processed | archived
  processed_to TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fixed_blocks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'commitment', -- class | commute | commitment | rest | unavailable | custom
  weekdays TEXT NOT NULL DEFAULT '[1,2,3,4,5]', -- JSON: 0=domingo ... 6=sábado
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  subject_id TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS activity_log (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  entity_id TEXT,
  action TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subject_materials (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'note', -- note | link | summary | material
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_subject_materials_subject ON subject_materials(subject_id);
CREATE INDEX IF NOT EXISTS idx_project_steps_project ON project_steps(project_id);
CREATE INDEX IF NOT EXISTS idx_project_notes_project ON project_notes(project_id);
CREATE INDEX IF NOT EXISTS idx_inbox_status ON inbox_items(status);
CREATE INDEX IF NOT EXISTS idx_fixed_blocks_active ON fixed_blocks(active);
CREATE TABLE IF NOT EXISTS finance_transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'expense', -- income | expense
  amount REAL NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'outros',
  description TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'pix',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS finance_budgets (
  id TEXT PRIMARY KEY, -- categoria de despesa
  monthly_limit REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS finance_goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target REAL NOT NULL DEFAULT 0,
  saved REAL NOT NULL DEFAULT 0,
  deadline TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_tracks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT 'Programação',
  status TEXT NOT NULL DEFAULT 'active', -- planned | active | done
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_steps (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL,
  title TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY(track_id) REFERENCES learning_tracks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS learning_sessions (
  id TEXT PRIMARY KEY,
  track_id TEXT,
  minutes INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(track_id) REFERENCES learning_tracks(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS flashcards (
  id TEXT PRIMARY KEY,
  subject_id TEXT,
  front TEXT NOT NULL,
  back TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  ease REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  last_reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(subject_id) REFERENCES subjects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS flashcard_reviews (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  reviewed_at TEXT NOT NULL,
  rating TEXT NOT NULL,
  previous_interval INTEGER NOT NULL DEFAULT 0,
  next_interval INTEGER NOT NULL DEFAULT 0,
  ease REAL NOT NULL DEFAULT 2.5,
  FOREIGN KEY(card_id) REFERENCES flashcards(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leisure_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'atividade', -- jogo | filme | serie | livro | lugar | atividade | experiencia
  status TEXT NOT NULL DEFAULT 'wishlist', -- wishlist | doing | done
  rating INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT 'tranquilo',
  energy INTEGER NOT NULL DEFAULT 3,
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Cortes de cabelo (Glow Up): a foto completa fica no IndexedDB, aqui fica a miniatura.
CREATE TABLE IF NOT EXISTS glowup_cuts (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  cut_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  barber TEXT NOT NULL DEFAULT '',
  price REAL,
  rating INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  photo_id TEXT,
  thumb TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Cargas registradas por exercício (progressão de treino).
CREATE TABLE IF NOT EXISTS exercise_logs (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL,
  exercise_id TEXT,
  exercise_name TEXT NOT NULL,
  date TEXT NOT NULL,
  sets INTEGER,
  reps TEXT NOT NULL DEFAULT '',
  weight REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(workout_id) REFERENCES workouts(id) ON DELETE CASCADE
);

-- Modo de Treino: sessao em andamento (retomavel) e series registradas nela.
-- A sessao so vira registro no historico (workout_logs) quando o treino termina.
CREATE TABLE IF NOT EXISTS workout_sessions (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- active | finished | discarded
  ended_at TEXT,
  duration_seconds INTEGER,
  rest_ends_at TEXT,
  rest_next_label TEXT NOT NULL DEFAULT '',
  workout_log_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(workout_id) REFERENCES workouts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS workout_session_sets (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  exercise_id TEXT,
  exercise_name TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  weight REAL,
  reps INTEGER NOT NULL,
  rir INTEGER,
  is_warmup INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(session_id) REFERENCES workout_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_status ON workout_sessions(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_workout_sessions_single_active ON workout_sessions(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_workout_session_sets_session ON workout_session_sets(session_id, exercise_id, set_index);
CREATE INDEX IF NOT EXISTS idx_glowup_cuts_date ON glowup_cuts(date);
CREATE INDEX IF NOT EXISTS idx_exercise_logs_exercise ON exercise_logs(exercise_id, date);
CREATE INDEX IF NOT EXISTS idx_finance_tx_date ON finance_transactions(date);
CREATE INDEX IF NOT EXISTS idx_learning_steps_track ON learning_steps(track_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_due ON flashcards(due_date);
CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_card ON flashcard_reviews(card_id);
CREATE INDEX IF NOT EXISTS idx_flashcard_reviews_date ON flashcard_reviews(reviewed_at);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_track ON learning_sessions(track_id);
CREATE INDEX IF NOT EXISTS idx_leisure_status ON leisure_items(status);
CREATE INDEX IF NOT EXISTS idx_journal_date ON journal_entries(date);

-- Música: só links e organização. Nada de mídia é baixado ou armazenado.
CREATE TABLE IF NOT EXISTS music_playlists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT 'foco',
  description TEXT NOT NULL DEFAULT '',
  workout_use INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS music_tracks (
  id TEXT PRIMARY KEY,
  playlist_id TEXT NOT NULL REFERENCES music_playlists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'link',
  favorite INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_music_tracks_playlist ON music_tracks(playlist_id);

CREATE TABLE IF NOT EXISTS music_plays (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL,
  playlist_id TEXT NOT NULL,
  played_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_music_plays_date ON music_plays(played_at);

-- Sessões de foco (timer). Independentes de música: dá para focar em silêncio.
CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  minutes INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  playlist_id TEXT,
  note TEXT NOT NULL DEFAULT ''
);

-- Biblioteca universal: metadados no SQLite, arquivo em si no IndexedDB.
CREATE TABLE IF NOT EXISTS library_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'link',
  description TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  favorite INTEGER NOT NULL DEFAULT 0,
  file_key TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS item_links (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'library',
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_label TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_library_kind ON library_items(kind);
CREATE INDEX IF NOT EXISTS idx_item_links_item ON item_links(item_type, item_id);

-- Mapas mentais: um registro por mapa; nos e fios ficam em JSON versionado.
-- Tabela adicionada depois da v1 (CREATE IF NOT EXISTS e idempotente em bancos antigos).
CREATE TABLE IF NOT EXISTS mind_maps (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mind_maps_updated ON mind_maps(updated_at);

-- Guarda-roupa e looks (adicionado depois da v1; idempotente em bancos antigos).
CREATE TABLE IF NOT EXISTS wardrobe_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'outros',
  color TEXT NOT NULL DEFAULT '',
  season TEXT NOT NULL DEFAULT 'todas',
  favorite INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  photo_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outfits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  occasion TEXT NOT NULL DEFAULT 'dia a dia',
  notes TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0,
  wear_count INTEGER NOT NULL DEFAULT 0,
  last_worn_on TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outfit_items (
  outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES wardrobe_items(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (outfit_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_outfit_items_item ON outfit_items(item_id);

-- Porquinhos: historico de depositos e retiradas das metas financeiras.
CREATE TABLE IF NOT EXISTS finance_goal_moves (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL REFERENCES finance_goals(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'deposit',
  amount REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_finance_goal_moves_goal ON finance_goal_moves(goal_id);

-- Autocuidado: avaliacao fisica e lista de compras (adicionado depois da v1; idempotente).
CREATE TABLE IF NOT EXISTS body_assessments (
  id TEXT PRIMARY KEY,
  measured_on TEXT NOT NULL,
  weight REAL,
  body_fat REAL,
  waist REAL,
  hip REAL,
  chest REAL,
  arm REAL,
  thigh REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_body_assessments_date ON body_assessments(measured_on);

CREATE TABLE IF NOT EXISTS shopping_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  quantity TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'outros',
  priority TEXT NOT NULL DEFAULT 'media',
  estimated_price REAL,
  bought INTEGER NOT NULL DEFAULT 0,
  bought_at TEXT,
  converted_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shopping_items_bought ON shopping_items(bought, category);

-- Porquinhos percentuais: envelopes mensais com fatias por categoria (v5).
CREATE TABLE IF NOT EXISTS piggy_banks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  base_amount REAL NOT NULL DEFAULT 0,
  month_ref TEXT NOT NULL DEFAULT '',
  recurring INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS piggy_allocations (
  id TEXT PRIMARY KEY,
  bank_id TEXT NOT NULL REFERENCES piggy_banks(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  percent REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_piggy_alloc_bank ON piggy_allocations(bank_id);

CREATE TABLE IF NOT EXISTS piggy_transactions (
  id TEXT PRIMARY KEY,
  bank_id TEXT NOT NULL REFERENCES piggy_banks(id) ON DELETE CASCADE,
  allocation_id TEXT NOT NULL REFERENCES piggy_allocations(id) ON DELETE CASCADE,
  description TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_piggy_tx_bank ON piggy_transactions(bank_id);
CREATE INDEX IF NOT EXISTS idx_piggy_tx_alloc ON piggy_transactions(allocation_id);
`;
