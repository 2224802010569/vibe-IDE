export type Scope =
  | { readonly kind: 'app' }
  | { readonly kind: 'workspace'; readonly workspaceId: string };

export type Key = string;

export type Namespace = string;

export type StorageValue = unknown;

export interface Entry {
  readonly key: Key;
  readonly value: StorageValue;
  readonly updatedAt: number;
}

export type BatchOperation =
  | { readonly type: 'set'; readonly key: Key; readonly value: StorageValue }
  | { readonly type: 'delete'; readonly key: Key };

export type BackupReason = 'manual' | 'scheduled' | 'pre-migration';

export interface BackupMeta {
  readonly id: string;
  readonly scopeKey: string;
  readonly createdAt: number;
  readonly sizeBytes: number;
  readonly reason: BackupReason;
  readonly filePath: string;
  readonly checksum: string;
}

export interface RetentionPolicy {
  readonly maxCount?: number;
  readonly maxAgeMs?: number;
}

export interface StorageChangedEvent {
  readonly type: 'storage.changed';
  readonly scope: Scope;
  readonly keys: readonly Key[];
  readonly reason: 'set' | 'delete' | 'batch' | 'purge' | 'restore';
  readonly timestamp: number;
}

export type StorageEventListener = (event: StorageChangedEvent) => void;

export interface StorageOptions {
  readonly baseDir: string;
  readonly retention?: RetentionPolicy;
  readonly onChanged?: StorageEventListener;
}

export interface StorageMigration {
  readonly version: number;
  readonly name: string;
  readonly upSql: string;
}

export interface SqliteDatabaseLike {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatementLike;
  close(): void;
}

export interface SqliteStatementLike {
  run(...params: unknown[]): { changes: number };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}
