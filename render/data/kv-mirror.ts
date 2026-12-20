import type { Entry, Scope } from '../api/contract';
import { matchesKeyOrPrefix } from '../lib/key-match';

export type MirrorListener = (changedKeys: readonly string[]) => void;

interface MirrorSubscription {
  readonly scopeKey: string;
  readonly target: string;
  readonly handler: MirrorListener;
}

function toScopeKey(scope: Scope): string {
  return scope.kind === 'app' ? 'app' : `workspace:${scope.workspaceId}`;
}

export class KvMirror {
  private readonly scopes = new Map<string, Map<string, unknown>>();
  private readonly subscriptions = new Set<MirrorSubscription>();

  read(params: { readonly scope: Scope; readonly key: string }): unknown {
    return this.scopes.get(toScopeKey(params.scope))?.get(params.key);
  }

  apply(params: {
    readonly scope: Scope;
    readonly entries?: readonly Entry[];
    readonly deletes?: readonly string[];
  }): void {
    const scopeKey = toScopeKey(params.scope);
    const map = this.ensureScopeMap(scopeKey);
    const changedKeys: string[] = [];

    for (const entry of params.entries ?? []) {
      map.set(entry.key, entry.value);
      changedKeys.push(entry.key);
    }

    for (const key of params.deletes ?? []) {
      if (map.delete(key)) {
        changedKeys.push(key);
      }
    }

    if (changedKeys.length > 0) {
      this.notify({ scopeKey, changedKeys });
    }
  }

  subscribe(params: {
    readonly scope: Scope;
    readonly target: string;
    readonly handler: MirrorListener;
  }): () => void {
    const sub: MirrorSubscription = {
      scopeKey: toScopeKey(params.scope),
      target: params.target,
      handler: params.handler,
    };
    this.subscriptions.add(sub);
    return () => {
      this.subscriptions.delete(sub);
    };
  }

  reset(params: { readonly scope: Scope }): void {
    const scopeKey = toScopeKey(params.scope);
    const map = this.scopes.get(scopeKey);
    if (!map) {
      return;
    }
    const keys = Array.from(map.keys());
    map.clear();
    if (keys.length > 0) {
      this.notify({ scopeKey, changedKeys: keys });
    }
  }

  private ensureScopeMap(scopeKey: string): Map<string, unknown> {
    let map = this.scopes.get(scopeKey);
    if (!map) {
      map = new Map<string, unknown>();
      this.scopes.set(scopeKey, map);
    }
    return map;
  }

  private notify(params: {
    readonly scopeKey: string;
    readonly changedKeys: readonly string[];
  }): void {
    for (const sub of this.subscriptions) {
      if (sub.scopeKey !== params.scopeKey) {
        continue;
      }
      const matched = params.changedKeys.filter((key) =>
        matchesKeyOrPrefix({ key, target: sub.target }),
      );
      if (matched.length > 0) {
        sub.handler(matched);
      }
    }
  }
}
