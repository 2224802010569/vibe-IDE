import fs from 'node:fs';
import { writeBackupSnapshot } from './backup-store';
import type { StorageCache } from './cache';
import { resolveBackupDir, resolveScopeDbPath, toScopeKey } from './rules';
import {
  checkpointSqlite,
  flushChangesBatch,
  getPendingMigrations,
  loadAllEntries,
  openSqliteDatabase,
  runMigrations,
} from './sqlite-store';
import type { Scope, SqliteDatabaseLike } from './types';

export interface OpenScopeHandle {
  readonly scope: Scope;
  readonly scopeKey: string;
  readonly dbPath: string;
  readonly db: SqliteDatabaseLike;
}

export interface LifecycleOpsContext {
  readonly baseDir: string;
  readonly cache: StorageCache;
}

export class LifecycleOps {
  private readonly handles = new Map<string, OpenScopeHandle>();
  private activeWorkspaceId: string | null = null;

  private readonly ctx: LifecycleOpsContext;

  constructor(ctx: LifecycleOpsContext) {
    this.ctx = ctx;
  }

  openScope(params: { readonly scope: Scope }): OpenScopeHandle {
    const scopeKey = toScopeKey(params.scope);
    const existing = this.handles.get(scopeKey);
    if (existing) {
      return existing;
    }

    const dbPath = resolveScopeDbPath({
      baseDir: this.ctx.baseDir,
      scope: params.scope,
    });
    const hadExistingDb = fs.existsSync(dbPath);
    const db = openSqliteDatabase(dbPath);

    try {
      this.backupBeforeMigrationIfNeeded({
        db,
        dbPath,
        scope: params.scope,
        scopeKey,
        hadExistingDb,
      });
      runMigrations(db);
      const entries = loadAllEntries(db);
      this.ctx.cache.initScope({ scopeKey, entries });
    } catch (error) {
      db.close();
      throw error;
    }

    const handle: OpenScopeHandle = {
      scope: params.scope,
      scopeKey,
      dbPath,
      db,
    };
    this.handles.set(scopeKey, handle);

    if (params.scope.kind === 'workspace') {
      this.activeWorkspaceId = params.scope.workspaceId;
    }

    console.info(
      `['open' - 'storage' - 'lifecycle-ops.ts']: opened scope ${scopeKey}`,
    );
    return handle;
  }

  flushScope(params: { readonly scope: Scope }): void {
    const scopeKey = toScopeKey(params.scope);
    const handle = this.requireHandle(scopeKey);
    const pending = this.ctx.cache.getPendingChanges(scopeKey);

    flushChangesBatch({
      db: handle.db,
      upserts: pending.upserts,
      deletes: pending.deletes,
    });
    this.ctx.cache.clearDirty(scopeKey);
  }

  flushAll(): void {
    for (const handle of this.handles.values()) {
      this.flushScope({ scope: handle.scope });
    }
  }

  switchWorkspace(params: { readonly workspaceId: string }): OpenScopeHandle {
    if (
      this.activeWorkspaceId !== null &&
      this.activeWorkspaceId !== params.workspaceId
    ) {
      this.closeScope({
        scope: { kind: 'workspace', workspaceId: this.activeWorkspaceId },
      });
    }
    return this.openScope({
      scope: { kind: 'workspace', workspaceId: params.workspaceId },
    });
  }

  closeScope(params: { readonly scope: Scope }): void {
    const scopeKey = toScopeKey(params.scope);
    const handle = this.handles.get(scopeKey);
    if (!handle) {
      return;
    }

    this.flushScope({ scope: params.scope });
    checkpointSqlite(handle.db);
    handle.db.close();
    this.handles.delete(scopeKey);
    this.ctx.cache.removeScope(scopeKey);

    if (
      params.scope.kind === 'workspace' &&
      this.activeWorkspaceId === params.scope.workspaceId
    ) {
      this.activeWorkspaceId = null;
    }

    console.info(
      `['close' - 'storage' - 'lifecycle-ops.ts']: closed scope ${scopeKey}`,
    );
  }

  closeAll(): void {
    const openHandles = Array.from(this.handles.values());
    for (const handle of openHandles) {
      this.closeScope({ scope: handle.scope });
    }
    console.info(
      `['shutdown' - 'storage' - 'lifecycle-ops.ts']: flushed and closed all scopes`,
    );
  }

  getHandle(scope: Scope): OpenScopeHandle | undefined {
    return this.handles.get(toScopeKey(scope));
  }

  isOpen(scope: Scope): boolean {
    return this.handles.has(toScopeKey(scope));
  }

  private requireHandle(scopeKey: string): OpenScopeHandle {
    const handle = this.handles.get(scopeKey);
    if (!handle) {
      throw new Error(`Storage scope is not open: "${scopeKey}"`);
    }
    return handle;
  }

  private backupBeforeMigrationIfNeeded(params: {
    readonly db: SqliteDatabaseLike;
    readonly dbPath: string;
    readonly scope: Scope;
    readonly scopeKey: string;
    readonly hadExistingDb: boolean;
  }): void {
    if (!params.hadExistingDb) {
      return;
    }
    const pending = getPendingMigrations(params.db);
    if (pending.length === 0) {
      return;
    }
    checkpointSqlite(params.db);
    const backupDir = resolveBackupDir({
      baseDir: this.ctx.baseDir,
      scope: params.scope,
    });
    writeBackupSnapshot({
      sourceDbPath: params.dbPath,
      backupDir,
      scopeKey: params.scopeKey,
      reason: 'pre-migration',
    });
  }
}
