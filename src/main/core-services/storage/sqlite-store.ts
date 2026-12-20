import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { STORAGE_MIGRATIONS } from './migrations';
import type { Entry, Key, SqliteDatabaseLike, StorageMigration } from './types';

function ensureParentDir(filePath: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

export function openSqliteDatabase(dbPath: string): SqliteDatabaseLike {
  ensureParentDir(dbPath);
  const db = new DatabaseSync(dbPath) as unknown as SqliteDatabaseLike;
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  console.info(
    `['open' - 'storage' - 'sqlite-store.ts']: opened database at ${dbPath}`,
  );
  return db;
}

export function getAppliedMigrationVersions(
  db: SqliteDatabaseLike,
): readonly number[] {
  const tableRow = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'",
    )
    .get();
  if (!tableRow) {
    return [];
  }
  const rows = db
    .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
    .all();
  return rows.map((row) => Number(row.version));
}

export function getPendingMigrations(
  db: SqliteDatabaseLike,
): readonly StorageMigration[] {
  const applied = new Set(getAppliedMigrationVersions(db));
  return STORAGE_MIGRATIONS.filter((m) => !applied.has(m.version));
}

export function runMigrations(db: SqliteDatabaseLike): number {
  const pending = getPendingMigrations(db);
  if (pending.length === 0) {
    return 0;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const migration of pending) {
      db.exec(migration.upSql);
      const insertStmt = db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
      );
      insertStmt.run(migration.version, migration.name, Date.now());
    }
    db.exec('COMMIT;');
    console.info(
      `['migrate' - 'storage' - 'sqlite-store.ts']: applied ${pending.length} migration(s)`,
    );
    return pending.length;
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
}

export function loadAllEntries(db: SqliteDatabaseLike): readonly Entry[] {
  const rows = db
    .prepare('SELECT key, value_json, updated_at FROM kv_entries')
    .all();
  return rows.map((row) => ({
    key: String(row.key),
    value: JSON.parse(String(row.value_json)) as unknown,
    updatedAt: Number(row.updated_at),
  }));
}

export function flushChangesBatch(params: {
  readonly db: SqliteDatabaseLike;
  readonly upserts: readonly Entry[];
  readonly deletes: readonly Key[];
}): void {
  if (params.upserts.length === 0 && params.deletes.length === 0) {
    return;
  }

  params.db.exec('BEGIN IMMEDIATE;');
  try {
    const upsertStmt = params.db.prepare(`
      INSERT INTO kv_entries (key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `);
    for (const entry of params.upserts) {
      upsertStmt.run(entry.key, JSON.stringify(entry.value), entry.updatedAt);
    }

    const deleteStmt = params.db.prepare(
      'DELETE FROM kv_entries WHERE key = ?',
    );
    for (const key of params.deletes) {
      deleteStmt.run(key);
    }

    params.db.exec('COMMIT;');
    console.info(
      `['flush' - 'storage' - 'sqlite-store.ts']: flushed ${params.upserts.length} upsert(s) and ${params.deletes.length} delete(s)`,
    );
  } catch (error) {
    params.db.exec('ROLLBACK;');
    throw error;
  }
}

export function checkpointSqlite(db: SqliteDatabaseLike): void {
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
}

export function checkSqliteIntegrity(filePath: string): boolean {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  const db = new DatabaseSync(filePath, {
    readOnly: true,
  }) as unknown as SqliteDatabaseLike;
  try {
    const row = db.prepare('PRAGMA integrity_check;').get();
    return row?.integrity_check === 'ok';
  } finally {
    db.close();
  }
}
