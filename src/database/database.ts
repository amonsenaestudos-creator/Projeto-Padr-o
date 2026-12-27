import { Capacitor } from '@capacitor/core';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { DB_NAME, DB_STORAGE_KEY, DB_VERSION, SCHEMA_SQL } from './schema';
import { idbGet, idbSet, requestPersistentStorage } from './webStore';
import { nowIso } from '@/utils/date';

type SqlParam = string | number | null;
type SqlRow = Record<string, unknown>;

export interface DbOperation {
  sql: string;
  params?: SqlParam[];
}

interface DBAdapter {
  init(): Promise<void>;
  flush?(): Promise<void>;
  execute(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<void>;
  batch(ops: DbOperation[]): Promise<void>;
  query<T extends SqlRow = SqlRow>(sql: string, params?: SqlParam[]): Promise<T[]>;
  close?(): Promise<void>;
}

/** Emite um aviso quando o navegador não consegue mais guardar os dados. */
export const STORAGE_WARNING_EVENT = 'central-storage-warning';
function notifyStorageWarning(message: string): void {
  try {
    window.dispatchEvent(new CustomEvent(STORAGE_WARNING_EVENT, { detail: message }));
  } catch { /* ambiente sem window (testes) */ }
}

const LEGACY_STORAGE_KEY = DB_STORAGE_KEY;

class WebSqliteAdapter implements DBAdapter {
  private db: SqlJsDatabase | null = null;
  /** Gravação pendente (debounce) para não exportar o banco a cada clique. */
  private persistTimer: number | null = null;
  private dirty = false;
  private chain: Promise<void> = Promise.resolve();
  private useLocalStorageFallback = false;
  private warned = false;

  async init(): Promise<void> {
    const SQL = await initSqlJs({
      locateFile: () => sqlWasmUrl,
    });

    let bytes = await idbGet<Uint8Array>(DB_STORAGE_KEY).catch(() => null);
    if (!bytes || bytes.length === 0) bytes = await this.migrateFromLocalStorage();
    this.db = bytes && bytes.length > 0 ? new SQL.Database(bytes) : new SQL.Database();

    void requestPersistentStorage();
    await this.executeNow('PRAGMA foreign_keys = ON;');
    this.registerFlushHooks();
  }

  /** Move o banco antigo (base64 no localStorage) para o IndexedDB. */
  private async migrateFromLocalStorage(): Promise<Uint8Array | null> {
    try {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!legacy) return null;
      const binary = atob(legacy);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const saved = await idbSet(DB_STORAGE_KEY, bytes);
      if (saved) localStorage.removeItem(LEGACY_STORAGE_KEY);
      return bytes;
    } catch {
      return null;
    }
  }

  private registerFlushHooks(): void {
    if (typeof window === 'undefined') return;
    const flush = () => { void this.flush(); };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  private ensureDb(): SqlJsDatabase {
    if (!this.db) throw new Error('Banco web (sql.js) não inicializado.');
    return this.db;
  }

  /** Marca que há mudanças e agenda a gravação (agrupa várias operações). */
  private persist(): void {
    this.dirty = true;
    if (this.persistTimer !== null || typeof window === 'undefined') {
      if (typeof window === 'undefined') void this.flush();
      return;
    }
    this.persistTimer = window.setTimeout(() => {
      this.persistTimer = null;
      void this.flush();
    }, 400);
  }

  /** Grava agora o arquivo do banco no IndexedDB. */
  async flush(): Promise<void> {
    if (this.persistTimer !== null) {
      window.clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!this.dirty || !this.db) return this.chain;
    this.dirty = false;
    let bytes: Uint8Array;
    try {
      bytes = this.db.export();
    } catch {
      this.dirty = true;
      return this.chain;
    }
    this.chain = this.chain.then(async () => {
      if (!this.useLocalStorageFallback) {
        const ok = await idbSet(DB_STORAGE_KEY, bytes);
        if (ok) return;
        this.useLocalStorageFallback = true;
      }
      this.saveToLocalStorage(bytes);
    });
    return this.chain;
  }

  private saveToLocalStorage(bytes: Uint8Array): void {
    try {
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      localStorage.setItem(LEGACY_STORAGE_KEY, btoa(binary));
    } catch {
      if (this.warned) return;
      this.warned = true;
      notifyStorageWarning(
        'O navegador não está conseguindo salvar seus dados (limite de armazenamento). Baixe um backup em Dados → Backup completo antes de continuar.',
      );
    }
  }

  /** Executa sem disparar gravação (usado no init). */
  private async executeNow(sql: string): Promise<void> {
    this.ensureDb().exec(sql);
  }

  async execute(sql: string): Promise<void> {
    const db = this.ensureDb();
    db.exec(sql);
    this.persist();
  }

  async run(sql: string, params: SqlParam[] = []): Promise<void> {
    const db = this.ensureDb();
    const stmt = db.prepare(sql);
    stmt.bind(params);
    stmt.step();
    stmt.free();
    this.persist();
  }

  async batch(ops: DbOperation[]): Promise<void> {
    if (ops.length === 0) return;
    const db = this.ensureDb();
    db.run('BEGIN');
    try {
      for (const op of ops) {
        const stmt = db.prepare(op.sql);
        stmt.bind(op.params ?? []);
        stmt.step();
        stmt.free();
      }
      db.run('COMMIT');
    } catch (err) {
      try { db.run('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    }
    this.persist();
  }

  async query<T extends SqlRow = SqlRow>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const db = this.ensureDb();
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }
}

class NativeSqliteAdapter implements DBAdapter {
  private conn: any = null;
  private sqlite: any = null;
  private dbName = DB_NAME;

  async init(): Promise<void> {
    // Dynamic import prevents web builds/dev from eagerly touching native plugin internals.
    const mod = await import('@capacitor-community/sqlite');
    const { CapacitorSQLite, SQLiteConnection } = mod as any;
    this.sqlite = new SQLiteConnection(CapacitorSQLite);

    const consistency = await this.sqlite.checkConnectionsConsistency().catch(() => ({ result: false }));
    const isConn = (await this.sqlite.isConnection(this.dbName, false)).result;
    if (consistency.result && isConn) {
      this.conn = await this.sqlite.retrieveConnection(this.dbName, false);
    } else {
      this.conn = await this.sqlite.createConnection(this.dbName, false, 'no-encryption', DB_VERSION, false);
    }
    await this.conn.open();
    await this.conn.execute('PRAGMA foreign_keys = ON;');
  }

  private ensureConn(): any {
    if (!this.conn) throw new Error('Banco nativo não inicializado.');
    return this.conn;
  }

  async execute(sql: string): Promise<void> {
    const conn = this.ensureConn();
    await conn.execute(sql);
  }

  async run(sql: string, params: SqlParam[] = []): Promise<void> {
    const conn = this.ensureConn();
    await conn.run(sql, params);
  }

  async batch(ops: DbOperation[]): Promise<void> {
    if (ops.length === 0) return;
    const conn = this.ensureConn();
    await conn.execute('BEGIN TRANSACTION;');
    try {
      for (const op of ops) await conn.run(op.sql, op.params ?? []);
      await conn.execute('COMMIT TRANSACTION;');
    } catch (err) {
      try { await conn.execute('ROLLBACK TRANSACTION;'); } catch { /* ignore */ }
      throw err;
    }
  }

  async query<T extends SqlRow = SqlRow>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const conn = this.ensureConn();
    const res = await conn.query(sql, params);
    return (res.values ?? []) as T[];
  }

  async close(): Promise<void> {
    if (this.conn && this.sqlite) {
      await this.sqlite.closeConnection(this.dbName, false).catch(() => undefined);
      this.conn = null;
    }
  }
}

class DatabaseManager {
  private adapter: DBAdapter | null = null;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._init().catch((err) => {
      this.initPromise = null;
      throw err;
    });
    return this.initPromise;
  }

  private async _init(): Promise<void> {
    const isNative = Capacitor.isNativePlatform();
    this.adapter = isNative ? new NativeSqliteAdapter() : new WebSqliteAdapter();
    await this.adapter.init();
    await this.adapter.execute(SCHEMA_SQL);
    await this.ensureMigrations();
    await this.ensureDefaultSettings();
  }

  private getAdapter(): DBAdapter {
    if (!this.adapter) throw new Error('Banco de dados não inicializado. Chame db.init() primeiro.');
    return this.adapter;
  }

  private async ensureMigrations(): Promise<void> {
    // NOTE: use the adapter directly here. Calling this.query/this.run would await
    // this.init(), which is the very promise currently running -> deadlock.
    const adapter = this.getAdapter();
    // Colunas adicionadas depois da v1: ignora erro se já existirem.
    const columnMigrations = [
      'ALTER TABLE tasks ADD COLUMN estimated_minutes INTEGER',
      'ALTER TABLE tasks ADD COLUMN project_id TEXT',
      'ALTER TABLE tasks ADD COLUMN original_due_date TEXT',
      'ALTER TABLE tasks ADD COLUMN postpone_count INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE tasks ADD COLUMN preferred_time TEXT',
      'ALTER TABLE tasks ADD COLUMN available_days TEXT',
      "ALTER TABLE tasks ADD COLUMN flexibility TEXT NOT NULL DEFAULT 'flexible'",
      'ALTER TABLE music_playlists ADD COLUMN cover_photo_id TEXT',
      'ALTER TABLE music_playlists ADD COLUMN workout_use INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE alarms ADD COLUMN on_date TEXT',
      "ALTER TABLE wardrobe_items ADD COLUMN photo_id TEXT NOT NULL DEFAULT ''",
    ];
    for (const sql of columnMigrations) {
      try { await adapter.run(sql); } catch { /* coluna já existe */ }
    }
    const existing = await adapter.query<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version ASC');
    if (!existing.some((m) => Number(m.version) === 1)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [1, 'initial_schema', nowIso()],
      );
    }
    if (!existing.some((m) => Number(m.version) === 2)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [2, 'intelligent_organization', nowIso()],
      );
    }
    if (!existing.some((m) => Number(m.version) === 3)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [3, 'active_workout_sessions', nowIso()],
      );
    }
    if (!existing.some((m) => Number(m.version) === 4)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [4, 'wardrobe_and_goal_moves', nowIso()],
      );
    }
    if (!existing.some((m) => Number(m.version) === 5)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [5, 'selfcare_piggy_banks_workout_music', nowIso()],
      );
    }
    if (!existing.some((m) => Number(m.version) === 6)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [6, 'alarm_single_date', nowIso()],
      );
    }
    if (!existing.some((m) => Number(m.version) === 7)) {
      await adapter.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [7, 'wardrobe_item_photo', nowIso()],
      );
    }
  }

  private async ensureDefaultSettings(): Promise<void> {
    const adapter = this.getAdapter();
    const defaults: Array<[string, string]> = [
      ['theme', 'dark'],
      ['day_start', '05:00'],
      ['sleep_time', '21:30'],
      ['notifications_enabled', 'true'],
      ['sound_enabled', 'true'],
      ['vibration_enabled', 'true'],
      ['academic_min_grade', '6'],
      ['attendance_min_percent', '75'],
      ['user_name', ''],
      ['auto_done_enabled', 'true'],
      ['auto_done_after_minutes', '180'],
    ];
    for (const [key, value] of defaults) {
      await adapter.run(
        'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING',
        [key, value, nowIso()],
      );
    }
  }

  /** Força a gravação imediata do banco web (IndexedDB). Seguro em qualquer plataforma. */
  async flush(): Promise<void> {
    try {
      await this.getAdapter().flush?.();
    } catch { /* gravação best effort */ }
  }

  async execute(sql: string): Promise<void> {
    await this.init();
    return this.getAdapter().execute(sql);
  }

  async run(sql: string, params: SqlParam[] = []): Promise<void> {
    await this.init();
    return this.getAdapter().run(sql, params);
  }

  async batch(ops: DbOperation[]): Promise<void> {
    await this.init();
    return this.getAdapter().batch(ops);
  }

  async query<T extends SqlRow = SqlRow>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    await this.init();
    return this.getAdapter().query<T>(sql, params);
  }
}

export const db = new DatabaseManager();
export type { SqlParam, SqlRow };
