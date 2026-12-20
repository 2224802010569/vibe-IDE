import type { Scope, StorageChangedEvent } from '../api/contract';
import type { RendererPorts } from '../api/ports';
import type { KvMirror } from '../data/kv-mirror';

export function createApplyStorageEvent(params: {
  readonly ports: RendererPorts;
  readonly mirror: KvMirror;
  readonly reloadScope: (input: { readonly scope: Scope }) => Promise<void>;
}) {
  return async function applyStorageEvent(input: {
    readonly event: StorageChangedEvent;
  }): Promise<void> {
    const { scope, keys, reason } = input.event;

    if (reason === 'restore' || keys.includes('*')) {
      params.mirror.reset({ scope });
      await params.reloadScope({ scope });
      return;
    }

    if (reason === 'purge' || reason === 'delete') {
      params.mirror.apply({ scope, deletes: keys });
      return;
    }

    const entries = await params.ports.state.snapshot({
      scope,
      prefixes: keys,
    });
    const foundKeys = new Set(entries.map((e) => e.key));
    const missingKeys = keys.filter((k) => !foundKeys.has(k));

    params.mirror.apply({
      scope,
      entries,
      deletes: missingKeys,
    });
  };
}
