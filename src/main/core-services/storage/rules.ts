import path from 'node:path';
import type { BackupMeta, RetentionPolicy, Scope } from './types';

const KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/;
const WORKSPACE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
const NAMESPACE_PATTERN = /^(ext\.[a-zA-Z0-9_-]+|core\.[a-zA-Z0-9_-]+)$/;

export const DEFAULT_RETENTION: Required<RetentionPolicy> = {
  maxCount: 10,
  maxAgeMs: 30 * 24 * 60 * 60 * 1000,
};

export function assertValidKey(key: string): void {
  if (!KEY_PATTERN.test(key)) {
    throw new Error(`Invalid storage key: "${key}"`);
  }
}

export function assertValidNamespace(namespace: string): void {
  if (!NAMESPACE_PATTERN.test(namespace)) {
    throw new Error(`Invalid storage namespace: "${namespace}"`);
  }
}

export function assertValidScope(scope: Scope): void {
  if (scope.kind === 'app') {
    return;
  }
  if (!WORKSPACE_ID_PATTERN.test(scope.workspaceId)) {
    throw new Error(`Invalid workspaceId: "${scope.workspaceId}"`);
  }
}

export function toScopeKey(scope: Scope): string {
  assertValidScope(scope);
  return scope.kind === 'app' ? 'app' : `workspace:${scope.workspaceId}`;
}

export function resolveScopeDbPath(params: {
  readonly baseDir: string;
  readonly scope: Scope;
}): string {
  assertValidScope(params.scope);
  const storageRoot = path.join(params.baseDir, 'storage');
  if (params.scope.kind === 'app') {
    return path.join(storageRoot, 'app.sqlite');
  }
  return path.join(
    storageRoot,
    'workspaces',
    `${params.scope.workspaceId}.sqlite`,
  );
}

export function resolveBackupDir(params: {
  readonly baseDir: string;
  readonly scope: Scope;
}): string {
  assertValidScope(params.scope);
  const backupRoot = path.join(params.baseDir, 'storage', 'backups');
  if (params.scope.kind === 'app') {
    return path.join(backupRoot, 'app');
  }
  return path.join(backupRoot, `workspace-${params.scope.workspaceId}`);
}

export function isKeyInNamespace(params: {
  readonly key: string;
  readonly namespace: string;
}): boolean {
  assertValidNamespace(params.namespace);
  const prefix = `${params.namespace}.`;
  return params.key === params.namespace || params.key.startsWith(prefix);
}

export function selectBackupsToPrune(params: {
  readonly backups: readonly BackupMeta[];
  readonly retention?: RetentionPolicy;
  readonly now?: number;
}): readonly BackupMeta[] {
  const maxCount = params.retention?.maxCount ?? DEFAULT_RETENTION.maxCount;
  const maxAgeMs = params.retention?.maxAgeMs ?? DEFAULT_RETENTION.maxAgeMs;
  const now = params.now ?? Date.now();
  const sorted = [...params.backups].sort((a, b) => b.createdAt - a.createdAt);

  return sorted.filter((item, index) => {
    const exceedsCount = index >= maxCount;
    const exceedsAge = now - item.createdAt > maxAgeMs;
    return exceedsCount || exceedsAge;
  });
}
