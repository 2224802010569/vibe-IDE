import type { StorageCache } from './cache';
import {
  assertValidKey,
  assertValidNamespace,
  isKeyInNamespace,
  toScopeKey,
} from './rules';
import type {
  BatchOperation,
  Entry,
  Key,
  Namespace,
  Scope,
  StorageChangedEvent,
  StorageEventListener,
  StorageValue,
} from './types';

export interface RecordOpsContext {
  readonly cache: StorageCache;
  readonly onChanged?: StorageEventListener;
}

function emitChanged(params: {
  readonly onChanged?: StorageEventListener;
  readonly scope: Scope;
  readonly keys: readonly Key[];
  readonly reason: StorageChangedEvent['reason'];
}): void {
  if (!params.onChanged || params.keys.length === 0) {
    return;
  }
  params.onChanged({
    type: 'storage.changed',
    scope: params.scope,
    keys: params.keys,
    reason: params.reason,
    timestamp: Date.now(),
  });
}

export class RecordOps {
  private readonly ctx: RecordOpsContext;

  constructor(ctx: RecordOpsContext) {
    this.ctx = ctx;
  }

  get<T = StorageValue>(params: {
    readonly scope: Scope;
    readonly key: Key;
    readonly defaultValue?: T;
  }): T | undefined {
    assertValidKey(params.key);
    const scopeKey = toScopeKey(params.scope);
    const entry = this.ctx.cache.getEntry({ scopeKey, key: params.key });
    if (entry === undefined) {
      return params.defaultValue;
    }
    return entry.value as T;
  }

  set(params: {
    readonly scope: Scope;
    readonly key: Key;
    readonly value: StorageValue;
  }): Entry {
    assertValidKey(params.key);
    const scopeKey = toScopeKey(params.scope);
    const entry = this.ctx.cache.setEntry({
      scopeKey,
      key: params.key,
      value: params.value,
    });
    emitChanged({
      onChanged: this.ctx.onChanged,
      scope: params.scope,
      keys: [params.key],
      reason: 'set',
    });
    return entry;
  }

  delete(params: { readonly scope: Scope; readonly key: Key }): boolean {
    assertValidKey(params.key);
    const scopeKey = toScopeKey(params.scope);
    const existed = this.ctx.cache.deleteEntry({ scopeKey, key: params.key });
    if (existed) {
      emitChanged({
        onChanged: this.ctx.onChanged,
        scope: params.scope,
        keys: [params.key],
        reason: 'delete',
      });
    }
    return existed;
  }

  list(params: {
    readonly scope: Scope;
    readonly prefix?: string;
  }): readonly Entry[] {
    const scopeKey = toScopeKey(params.scope);
    return this.ctx.cache.listEntries({
      scopeKey,
      prefix: params.prefix,
    });
  }

  batch(params: {
    readonly scope: Scope;
    readonly operations: readonly BatchOperation[];
  }): void {
    const scopeKey = toScopeKey(params.scope);
    for (const op of params.operations) {
      assertValidKey(op.key);
    }

    const snapshot = this.ctx.cache.snapshotScope(scopeKey);
    const changedKeys: Key[] = [];

    try {
      for (const op of params.operations) {
        this.applyBatchOperation({ scopeKey, op, changedKeys });
      }
    } catch (error) {
      this.ctx.cache.restoreScopeSnapshot({ scopeKey, snapshot });
      throw error;
    }

    emitChanged({
      onChanged: this.ctx.onChanged,
      scope: params.scope,
      keys: changedKeys,
      reason: 'batch',
    });
  }

  purgeNamespace(params: {
    readonly scope: Scope;
    readonly namespace: Namespace;
  }): readonly Key[] {
    assertValidNamespace(params.namespace);
    const scopeKey = toScopeKey(params.scope);
    const entries = this.ctx.cache.listEntries({ scopeKey });
    const removedKeys: Key[] = [];

    for (const entry of entries) {
      if (isKeyInNamespace({ key: entry.key, namespace: params.namespace })) {
        this.ctx.cache.deleteEntry({ scopeKey, key: entry.key });
        removedKeys.push(entry.key);
      }
    }

    emitChanged({
      onChanged: this.ctx.onChanged,
      scope: params.scope,
      keys: removedKeys,
      reason: 'purge',
    });

    console.info(
      `['purge' - 'storage' - 'record-ops.ts']: purged ${removedKeys.length} key(s) for ${params.namespace}`,
    );
    return removedKeys;
  }

  private applyBatchOperation(params: {
    readonly scopeKey: string;
    readonly op: BatchOperation;
    readonly changedKeys: Key[];
  }): void {
    if (params.op.type === 'set') {
      this.ctx.cache.setEntry({
        scopeKey: params.scopeKey,
        key: params.op.key,
        value: params.op.value,
      });
      params.changedKeys.push(params.op.key);
      return;
    }
    const existed = this.ctx.cache.deleteEntry({
      scopeKey: params.scopeKey,
      key: params.op.key,
    });
    if (existed) {
      params.changedKeys.push(params.op.key);
    }
  }
}
