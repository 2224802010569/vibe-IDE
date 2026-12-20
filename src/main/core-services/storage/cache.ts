import type { Entry, Key, StorageValue } from './types';

export interface ScopeCacheState {
  readonly entries: Map<Key, Entry>;
  readonly dirtyUpserts: Set<Key>;
  readonly dirtyDeletes: Set<Key>;
}

export class StorageCache {
  private readonly scopes = new Map<string, ScopeCacheState>();

  initScope(params: {
    readonly scopeKey: string;
    readonly entries: readonly Entry[];
  }): void {
    const map = new Map<Key, Entry>();
    for (const entry of params.entries) {
      map.set(entry.key, entry);
    }
    this.scopes.set(params.scopeKey, {
      entries: map,
      dirtyUpserts: new Set<Key>(),
      dirtyDeletes: new Set<Key>(),
    });
  }

  hasScope(scopeKey: string): boolean {
    return this.scopes.has(scopeKey);
  }

  getEntry(params: {
    readonly scopeKey: string;
    readonly key: Key;
  }): Entry | undefined {
    return this.scopes.get(params.scopeKey)?.entries.get(params.key);
  }

  setEntry(params: {
    readonly scopeKey: string;
    readonly key: Key;
    readonly value: StorageValue;
    readonly updatedAt?: number;
  }): Entry {
    const state = this.requireScope(params.scopeKey);
    const entry: Entry = {
      key: params.key,
      value: params.value,
      updatedAt: params.updatedAt ?? Date.now(),
    };
    state.entries.set(params.key, entry);
    state.dirtyDeletes.delete(params.key);
    state.dirtyUpserts.add(params.key);
    return entry;
  }

  deleteEntry(params: {
    readonly scopeKey: string;
    readonly key: Key;
  }): boolean {
    const state = this.requireScope(params.scopeKey);
    const existed = state.entries.delete(params.key);
    state.dirtyUpserts.delete(params.key);
    state.dirtyDeletes.add(params.key);
    return existed;
  }

  listEntries(params: {
    readonly scopeKey: string;
    readonly prefix?: string;
  }): readonly Entry[] {
    const state = this.requireScope(params.scopeKey);
    const prefix = params.prefix ?? '';
    const result: Entry[] = [];
    for (const entry of state.entries.values()) {
      if (prefix === '' || entry.key.startsWith(prefix)) {
        result.push(entry);
      }
    }
    return result.sort((a, b) => a.key.localeCompare(b.key));
  }

  getPendingChanges(scopeKey: string): {
    readonly upserts: readonly Entry[];
    readonly deletes: readonly Key[];
  } {
    const state = this.requireScope(scopeKey);
    const upserts: Entry[] = [];
    for (const key of state.dirtyUpserts) {
      const entry = state.entries.get(key);
      if (entry !== undefined) {
        upserts.push(entry);
      }
    }
    return {
      upserts,
      deletes: Array.from(state.dirtyDeletes),
    };
  }

  clearDirty(scopeKey: string): void {
    const state = this.scopes.get(scopeKey);
    if (!state) {
      return;
    }
    state.dirtyUpserts.clear();
    state.dirtyDeletes.clear();
  }

  snapshotScope(scopeKey: string): ScopeCacheState {
    const state = this.requireScope(scopeKey);
    return {
      entries: new Map(state.entries),
      dirtyUpserts: new Set(state.dirtyUpserts),
      dirtyDeletes: new Set(state.dirtyDeletes),
    };
  }

  restoreScopeSnapshot(params: {
    readonly scopeKey: string;
    readonly snapshot: ScopeCacheState;
  }): void {
    this.scopes.set(params.scopeKey, params.snapshot);
  }

  removeScope(scopeKey: string): void {
    this.scopes.delete(scopeKey);
  }

  listLoadedScopes(): readonly string[] {
    return Array.from(this.scopes.keys());
  }

  private requireScope(scopeKey: string): ScopeCacheState {
    const state = this.scopes.get(scopeKey);
    if (!state) {
      throw new Error(`Storage scope is not open: "${scopeKey}"`);
    }
    return state;
  }
}
