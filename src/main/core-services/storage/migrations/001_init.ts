import type { StorageMigration } from '../types';

export const migration001Init: StorageMigration = {
  version: 1,
  name: '001_init',
  upSql: `
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kv_entries (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_kv_entries_updated_at
      ON kv_entries (updated_at);
  `,
};
