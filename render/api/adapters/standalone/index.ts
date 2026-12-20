import { createRendererLogger } from '../../../lib/log';
import { isValidKeyFormat } from '../../../lib/key-match';
import {
  RendererError,
  type BatchOperation,
  type Entry,
  type RegistryItem,
  type RendererEvent,
  type Scope,
} from '../../contract';
import type { EventFilter, RendererPorts } from '../../ports';

const log = createRendererLogger({
  task: 'adapter',
  module: 'renderer',
  file: 'standalone',
});

function toScopeKey(scope: Scope): string {
  return scope.kind === 'app' ? 'app' : `workspace:${scope.workspaceId}`;
}

function matchesEventFilter(params: {
  readonly event: RendererEvent;
  readonly filter?: EventFilter;
}): boolean {
  const filter = params.filter;
  if (!filter) {
    return true;
  }
  if (filter.scope && params.event.type === 'storage.changed') {
    if (toScopeKey(params.event.scope) !== toScopeKey(filter.scope)) {
      return false;
    }
  }
  if (filter.prefix && params.event.type === 'storage.changed') {
    const prefix = filter.prefix;
    const hit = params.event.keys.some(
      (k) => k === '*' || k.startsWith(prefix),
    );
    if (!hit) {
      return false;
    }
  }
  return true;
}

export interface StandaloneAdapterOptions {
  readonly initialScopes?: readonly Scope[];
  readonly registryItems?: readonly RegistryItem[];
  readonly commandHandlers?: Record<
    string,
    (args?: Record<string, unknown>) => unknown | Promise<unknown>
  >;
}

export function createStandalonePorts(
  options: StandaloneAdapterOptions = {},
): RendererPorts & { emitEvent(event: RendererEvent): void } {
  const stores = new Map<string, Map<string, Entry>>();
  const listeners = new Set<{
    readonly type: RendererEvent['type'];
    readonly filter?: EventFilter;
    readonly handler: (event: RendererEvent) => void;
  }>();
  const openScopes: Scope[] = [...(options.initialScopes ?? [{ kind: 'app' }])];
  for (const s of openScopes) {
    stores.set(toScopeKey(s), new Map());
  }

  const emitEvent = (event: RendererEvent): void => {
    for (const sub of listeners) {
      if (
        sub.type === event.type &&
        matchesEventFilter({ event, filter: sub.filter })
      ) {
        sub.handler(event);
      }
    }
  };

  const requireStore = (scope: Scope): Map<string, Entry> => {
    const store = stores.get(toScopeKey(scope));
    if (!store) {
      throw new RendererError({
        code: 'SCOPE_NOT_OPEN',
        message: `Scope not open: ${toScopeKey(scope)}`,
      });
    }
    return store;
  };

  const applyOp = (params: {
    readonly store: Map<string, Entry>;
    readonly op: BatchOperation;
    readonly changedKeys: string[];
  }): void => {
    if (!isValidKeyFormat(params.op.key)) {
      throw new RendererError({
        code: 'INVALID_KEY',
        message: `Invalid key: "${params.op.key}"`,
      });
    }
    if (params.op.type === 'set') {
      params.store.set(params.op.key, {
        key: params.op.key,
        value: params.op.value,
        updatedAt: Date.now(),
      });
      params.changedKeys.push(params.op.key);
      return;
    }
    if (params.store.delete(params.op.key)) {
      params.changedKeys.push(params.op.key);
    }
  };

  return {
    emitEvent,
    state: {
      async get({ scope, key, defaultValue }) {
        const entry = requireStore(scope).get(key);
        return entry ? entry.value : defaultValue;
      },
      async set({ scope, key, value }) {
        const store = requireStore(scope);
        const entry: Entry = { key, value, updatedAt: Date.now() };
        store.set(key, entry);
        emitEvent({
          type: 'storage.changed',
          scope,
          keys: [key],
          reason: 'set',
          timestamp: Date.now(),
        });
        return entry;
      },
      async delete({ scope, key }) {
        const existed = requireStore(scope).delete(key);
        if (existed) {
          emitEvent({
            type: 'storage.changed',
            scope,
            keys: [key],
            reason: 'delete',
            timestamp: Date.now(),
          });
        }
        return existed;
      },
      async list({ scope, prefix = '' }) {
        const store = requireStore(scope);
        return Array.from(store.values())
          .filter((e) => prefix === '' || e.key.startsWith(prefix))
          .sort((a, b) => a.key.localeCompare(b.key));
      },
      async batch({ scope, operations }) {
        const store = requireStore(scope);
        const snapshot = new Map(store);
        const changedKeys: string[] = [];
        try {
          for (const op of operations) {
            applyOp({ store, op, changedKeys });
          }
        } catch (err) {
          stores.set(toScopeKey(scope), snapshot);
          throw err;
        }
        if (changedKeys.length > 0) {
          emitEvent({
            type: 'storage.changed',
            scope,
            keys: changedKeys,
            reason: 'batch',
            timestamp: Date.now(),
          });
        }
      },
      async snapshot({ scope, prefixes }) {
        const store = requireStore(scope);
        return Array.from(store.values()).filter((e) =>
          prefixes.some((p) => e.key.startsWith(p)),
        );
      },
      async activeScope() {
        return [...openScopes];
      },
    },
    command: {
      async invoke<T>({
        name,
        args,
      }: {
        readonly name: string;
        readonly args?: Record<string, unknown>;
      }) {
        const handler = options.commandHandlers?.[name];
        if (!handler) {
          log(`command invoked without handler: ${name}`, args);
          return undefined as T;
        }
        return (await handler(args)) as T;
      },
    },
    event: {
      subscribe({ type, filter, handler }) {
        const entry = {
          type,
          filter,
          handler: handler as (event: RendererEvent) => void,
        };
        listeners.add(entry);
        return () => {
          listeners.delete(entry);
        };
      },
    },
    registry: {
      async snapshot(params) {
        const items = options.registryItems ?? [];
        if (!params?.kinds) {
          return items;
        }
        const kindSet = new Set(params.kinds);
        return items.filter((item) => kindSet.has(item.kind));
      },
    },
  };
}
