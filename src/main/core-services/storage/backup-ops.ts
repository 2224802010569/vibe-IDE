import {
  deleteBackupFiles,
  readBackupList,
  replaceDatabaseFromBackup,
  verifyBackupChecksum,
  writeBackupSnapshot,
} from './backup-store';
import type { LifecycleOps } from './lifecycle-ops';
import {
  resolveBackupDir,
  resolveScopeDbPath,
  selectBackupsToPrune,
  toScopeKey,
} from './rules';
import { checkSqliteIntegrity, checkpointSqlite } from './sqlite-store';
import type {
  BackupMeta,
  BackupReason,
  RetentionPolicy,
  Scope,
  StorageEventListener,
} from './types';

export interface BackupOpsContext {
  readonly baseDir: string;
  readonly lifecycle: LifecycleOps;
  readonly defaultRetention?: RetentionPolicy;
  readonly onChanged?: StorageEventListener;
}

export interface BackupScheduleHandle {
  stop(): void;
}

export class BackupOps {
  private readonly timers = new Set<ReturnType<typeof setInterval>>();

  private readonly ctx: BackupOpsContext;

  constructor(ctx: BackupOpsContext) {
    this.ctx = ctx;
  }

  createBackup(params: {
    readonly scope: Scope;
    readonly reason?: BackupReason;
  }): BackupMeta {
    const scopeKey = toScopeKey(params.scope);
    const handle = this.ctx.lifecycle.getHandle(params.scope);
    if (handle) {
      this.ctx.lifecycle.flushScope({ scope: params.scope });
      checkpointSqlite(handle.db);
    }

    const sourceDbPath = resolveScopeDbPath({
      baseDir: this.ctx.baseDir,
      scope: params.scope,
    });
    const backupDir = resolveBackupDir({
      baseDir: this.ctx.baseDir,
      scope: params.scope,
    });

    return writeBackupSnapshot({
      sourceDbPath,
      backupDir,
      scopeKey,
      reason: params.reason ?? 'manual',
    });
  }

  listBackups(params: { readonly scope: Scope }): readonly BackupMeta[] {
    const backupDir = resolveBackupDir({
      baseDir: this.ctx.baseDir,
      scope: params.scope,
    });
    return readBackupList(backupDir);
  }

  verifyBackup(params: {
    readonly scope: Scope;
    readonly backupId: string;
  }): boolean {
    const meta = this.findBackup(params);
    if (!meta) {
      return false;
    }
    if (!verifyBackupChecksum(meta)) {
      return false;
    }
    return checkSqliteIntegrity(meta.filePath);
  }

  restoreBackup(params: {
    readonly scope: Scope;
    readonly backupId: string;
  }): void {
    const meta = this.findBackup(params);
    if (!meta) {
      throw new Error(`Backup not found: "${params.backupId}"`);
    }
    if (!this.verifyBackup(params)) {
      throw new Error(`Backup failed integrity check: "${params.backupId}"`);
    }

    const wasOpen = this.ctx.lifecycle.isOpen(params.scope);
    if (wasOpen) {
      this.ctx.lifecycle.closeScope({ scope: params.scope });
    }

    const targetDbPath = resolveScopeDbPath({
      baseDir: this.ctx.baseDir,
      scope: params.scope,
    });
    replaceDatabaseFromBackup({
      backupFilePath: meta.filePath,
      targetDbPath,
    });

    this.ctx.lifecycle.openScope({ scope: params.scope });

    if (this.ctx.onChanged) {
      this.ctx.onChanged({
        type: 'storage.changed',
        scope: params.scope,
        keys: ['*'],
        reason: 'restore',
        timestamp: Date.now(),
      });
    }

    console.info(
      `['restore' - 'storage' - 'backup-ops.ts']: restored ${meta.scopeKey} from ${meta.id}`,
    );
  }

  pruneBackups(params: {
    readonly scope: Scope;
    readonly retention?: RetentionPolicy;
  }): readonly BackupMeta[] {
    const backups = this.listBackups({ scope: params.scope });
    const toRemove = selectBackupsToPrune({
      backups,
      retention: params.retention ?? this.ctx.defaultRetention,
    });

    for (const meta of toRemove) {
      deleteBackupFiles(meta);
    }

    console.info(
      `['prune' - 'storage' - 'backup-ops.ts']: pruned ${toRemove.length} backup(s)`,
    );
    return toRemove;
  }

  scheduleBackup(params: {
    readonly scope: Scope;
    readonly intervalMs: number;
    readonly retention?: RetentionPolicy;
  }): BackupScheduleHandle {
    const timer = setInterval(() => {
      this.createBackup({ scope: params.scope, reason: 'scheduled' });
      this.pruneBackups({ scope: params.scope, retention: params.retention });
    }, params.intervalMs);

    this.timers.add(timer);
    return {
      stop: () => {
        clearInterval(timer);
        this.timers.delete(timer);
      },
    };
  }

  stopAllSchedules(): void {
    for (const timer of this.timers) {
      clearInterval(timer);
    }
    this.timers.clear();
  }

  private findBackup(params: {
    readonly scope: Scope;
    readonly backupId: string;
  }): BackupMeta | undefined {
    const backups = this.listBackups({ scope: params.scope });
    return backups.find((item) => item.id === params.backupId);
  }
}
