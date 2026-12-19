import { Capacitor } from '@capacitor/core';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { DB_NAME, DB_STORAGE_KEY, DB_VERSION, SCHEMA_SQL } from './schema';
import { nowIso } from '@/utils/date';

type SqlParam = string | number | null;
type SqlRow = Record<string, unknown>;

export interface DbOperation {
  sql: string;
  params?: SqlParam[];
}

interface DBAdapter {
  init(): Promise<void>;
  execute(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<void>;
  batch(ops: DbOperation[]): Promise<void>;
  query<T extends SqlRow = SqlRow>(sql: string, params?: SqlParam[]): Promise<T[]>;
  close?(): Promise<void>;
}

class WebSqliteAdapter implements DBAdapter {
  private db: SqlJsDatabase | null = null;

  async init(): Promise<void> {
    const SQL = await initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
    const saved = localStorage.getItem(DB_STORAGE_KEY);
    if (saved) {
      try {
        const bytes = Uint8Array.from(atob(saved), (c) => c.charCodeAt(0));
        this.db = new SQL.Database(bytes);
      } catch {
        this.db = new SQL.Database();
      }
    } else {
      this.db = new SQL.Database();
    }
    await this.execute('PRAGMA foreign_keys = ON;');
  }

  private ensureDb(): SqlJsDatabase {
    if (!this.db) throw new Error('Banco web (sql.js) não inicializado.');
    return this.db;
  }

  private persist(): void {
    const db = this.ensureDb();
    const data = db.export();
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < data.length; i += chunk) {
      binary += String.fromCharCode(...data.subarray(i, i + chunk));
    }
    localStorage.setItem(DB_STORAGE_KEY, btoa(binary));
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
