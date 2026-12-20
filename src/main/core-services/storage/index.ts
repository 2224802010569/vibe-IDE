import { BackupOps, type BackupScheduleHandle } from './backup-ops';
import { StorageCache } from './cache';
import { LifecycleOps, type OpenScopeHandle } from './lifecycle-ops';
import { RecordOps } from './record-ops';
import type {
  BackupMeta,
  BackupReason,
  BatchOperation,
  Entry,
  Key,
  Namespace,
  RetentionPolicy,
  Scope,
  StorageChangedEvent,
  StorageEventListener,
  StorageOptions,
  StorageValue,
} from './types';

export type {
  BackupMeta,
  BackupReason,
  BackupScheduleHandle,
  BatchOperation,
  Entry,
  Key,
  Namespace,
  OpenScopeHandle,
  RetentionPolicy,
  Scope,
  StorageChangedEvent,
  StorageEventListener,
  StorageOptions,
  StorageValue,
};

export interface StorageService {
  get<T = StorageValue>(params: {
    readonly scope: Scope;
    readonly key: Key;
    readonly defaultValue?: T;
  }): T | undefined;
  set(params: {
    readonly scope: Scope;
    readonly key: Key;
    readonly value: StorageValue;
  }): Entry;
  delete(params: { readonly scope: Scope; readonly key: Key }): boolean;
  list(params: {
    readonly scope: Scope;
    readonly prefix?: string;
  }): readonly Entry[];
  batch(params: {
    readonly scope: Scope;
    readonly operations: readonly BatchOperation[];
  }): void;
  purgeNamespace(params: {
    readonly scope: Scope;
    readonly namespace: Namespace;
  }): readonly Key[];

  openScope(params: { readonly scope: Scope }): OpenScopeHandle;
  flushScope(params: { readonly scope: Scope }): void;
  flushAll(): void;
  switchWorkspace(params: { readonly workspaceId: string }): OpenScopeHandle;
  closeScope(params: { readonly scope: Scope }): void;
  closeAll(): void;

  createBackup(params: {
    readonly scope: Scope;
    readonly reason?: BackupReason;
  }): BackupMeta;
  listBackups(params: { readonly scope: Scope }): readonly BackupMeta[];
  verifyBackup(params: {
    readonly scope: Scope;
    readonly backupId: string;
  }): boolean;
  restoreBackup(params: {
    readonly scope: Scope;
    readonly backupId: string;
  }): void;
  pruneBackups(params: {
    readonly scope: Scope;
    readonly retention?: RetentionPolicy;
  }): readonly BackupMeta[];
  scheduleBackup(params: {
    readonly scope: Scope;
    readonly intervalMs: number;
    readonly retention?: RetentionPolicy;
  }): BackupScheduleHandle;
}

export function createStorageService(options: StorageOptions): StorageService {
  const cache = new StorageCache();
  const records = new RecordOps({ cache, onChanged: options.onChanged });
  const lifecycle = new LifecycleOps({ baseDir: options.baseDir, cache });
  const backups = new BackupOps({
    baseDir: options.baseDir,
    lifecycle,
    defaultRetention: options.retention,
    onChanged: options.onChanged,
  });

  return {
    get: (params) => records.get(params),
    set: (params) => records.set(params),
    delete: (params) => records.delete(params),
    list: (params) => records.list(params),
    batch: (params) => records.batch(params),
    purgeNamespace: (params) => records.purgeNamespace(params),

    openScope: (params) => lifecycle.openScope(params),
    flushScope: (params) => lifecycle.flushScope(params),
    flushAll: () => lifecycle.flushAll(),
    switchWorkspace: (params) => lifecycle.switchWorkspace(params),
    closeScope: (params) => lifecycle.closeScope(params),
    closeAll: () => {
      backups.stopAllSchedules();
      lifecycle.closeAll();
    },

    createBackup: (params) => backups.createBackup(params),
    listBackups: (params) => backups.listBackups(params),
    verifyBackup: (params) => backups.verifyBackup(params),
    restoreBackup: (params) => backups.restoreBackup(params),
    pruneBackups: (params) => backups.pruneBackups(params),
    scheduleBackup: (params) => backups.scheduleBackup(params),
  };
}
