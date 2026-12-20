import type {
  RegistryItem,
  RegistryKind,
} from '../../../../../shared/contract';
import type { CommandRegistryService } from '../api/contract';
import { assertValidInvokeInput, assertValidRegisterInput } from '../api/gate';
import type { RegistryEventSink, RegistryGatePort } from '../api/ports';
import { buildRegistryKey } from '../domain';
import { REGISTRY_CONSTS } from '../obj/const';
import type { StoredRegistryEntry } from '../obj/entity';
import { CommandRegistryError } from '../obj/error';

export function createCommandRegistryService(options?: {
  readonly eventSink?: RegistryEventSink;
  readonly gate?: RegistryGatePort;
}): CommandRegistryService {
  const entries = new Map<string, StoredRegistryEntry>();

  const countByOwner = (owner: string): number => {
    let count = 0;
    for (const entry of entries.values()) {
      if (entry.item.owner === owner) {
        count += 1;
      }
    }
    return count;
  };

  const emitChanged = (params: {
    readonly kind: RegistryKind;
    readonly action: 'added' | 'updated' | 'removed';
    readonly names: readonly string[];
    readonly owner: string;
  }): void => {
    if (params.names.length === 0) {
      return;
    }
    options?.eventSink?.emitChanged({
      type: 'registry.changed',
      kind: params.kind,
      action: params.action,
      names: params.names,
      owner: params.owner,
      timestamp: Date.now(),
    });
  };

  const unregisterItem = (params: {
    readonly kind: RegistryKind;
    readonly name: string;
    readonly owner: string;
  }): boolean => {
    const key = buildRegistryKey({ kind: params.kind, name: params.name });
    const existing = entries.get(key);
    if (!existing || existing.item.owner !== params.owner) {
      return false;
    }
    entries.delete(key);
    emitChanged({
      kind: params.kind,
      action: 'removed',
      names: [params.name],
      owner: params.owner,
    });
    return true;
  };

  return {
    register(input) {
      const valid = assertValidRegisterInput(input);
      const key = buildRegistryKey({ kind: valid.kind, name: valid.name });
      if (entries.has(key)) {
        throw new CommandRegistryError({
          code: 'SLOT_CONFLICT',
          message: `Registry item "${key}" is already registered`,
        });
      }
      if (countByOwner(valid.owner) >= REGISTRY_CONSTS.MAX_ITEMS_PER_OWNER) {
        throw new CommandRegistryError({
          code: 'PERMISSION_DENIED',
          message: `Owner "${valid.owner}" exceeded registry quota`,
        });
      }

      const item: RegistryItem = {
        kind: valid.kind,
        name: valid.name,
        owner: valid.owner,
        schema: valid.schema,
      };
      entries.set(key, { item, handler: valid.handler });
      emitChanged({
        kind: valid.kind,
        action: 'added',
        names: [valid.name],
        owner: valid.owner,
      });

      return () => {
        unregisterItem({
          kind: valid.kind,
          name: valid.name,
          owner: valid.owner,
        });
      };
    },

    unregisterItem,

    unregisterByOwner(owner) {
      const removedByKind = new Map<RegistryKind, string[]>();
      const allRemoved: string[] = [];

      for (const [key, entry] of entries.entries()) {
        if (entry.item.owner !== owner) {
          continue;
        }
        entries.delete(key);
        allRemoved.push(entry.item.name);
        const list = removedByKind.get(entry.item.kind) ?? [];
        list.push(entry.item.name);
        removedByKind.set(entry.item.kind, list);
      }

      for (const [kind, names] of removedByKind.entries()) {
        emitChanged({ kind, action: 'removed', names, owner });
      }
      return allRemoved;
    },

    snapshot(query) {
      const result: RegistryItem[] = [];
      for (const entry of entries.values()) {
        if (query?.kind && entry.item.kind !== query.kind) {
          continue;
        }
        if (query?.owner && entry.item.owner !== query.owner) {
          continue;
        }
        result.push(entry.item);
      }
      return result;
    },

    async invoke<T = unknown>(input: {
      readonly owner?: string;
      readonly name: string;
      readonly args?: unknown;
    }): Promise<T> {
      const valid = assertValidInvokeInput(input);
      const key = buildRegistryKey({ kind: 'command', name: valid.name });
      const entry = entries.get(key);
      if (!entry || !entry.handler) {
        throw new CommandRegistryError({
          code: 'NOT_FOUND',
          message: `Command not found: "${valid.name}"`,
        });
      }

      if (options?.gate && valid.owner) {
        options.gate.assertInvokeAllowed({
          owner: valid.owner,
          command: valid.name,
        });
      }

      return (await entry.handler(valid.args)) as T;
    },
  };
}
