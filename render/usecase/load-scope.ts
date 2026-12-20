import type { Scope, StorageChangedEvent } from '../api/contract';
import type { RendererPorts } from '../api/ports';
import type { KvMirror } from '../data/kv-mirror';
import { createRendererLogger } from '../lib/log';

const log = createRendererLogger({
  task: 'loadScope',
  module: 'renderer',
  file: 'load-scope',
});

const DEFAULT_PREFIXES: readonly string[] = ['core.ui.', 'ext.'];

export function createLoadScope(params: {
  readonly ports: RendererPorts;
  readonly mirror: KvMirror;
}) {
  return async function loadScope(input: {
    readonly scope: Scope;
    readonly prefixes?: readonly string[];
  }): Promise<void> {
    const dirtyKeys = new Set<string>();
    const unsubscribe = params.ports.event.subscribe<StorageChangedEvent>({
      type: 'storage.changed',
      filter: { scope: input.scope },
      handler: (event) => {
        for (const key of event.keys) {
          dirtyKeys.add(key);
        }
      },
    });

    try {
      const prefixes = input.prefixes ?? DEFAULT_PREFIXES;
      const entries = await params.ports.state.snapshot({
        scope: input.scope,
        prefixes,
      });
      params.mirror.apply({ scope: input.scope, entries });

      if (dirtyKeys.size > 0) {
        const refreshed = await params.ports.state.snapshot({
          scope: input.scope,
          prefixes: Array.from(dirtyKeys),
        });
        params.mirror.apply({ scope: input.scope, entries: refreshed });
      }
      log('loaded scope snapshot into mirror', {
        scope: input.scope,
        count: entries.length,
      });
    } finally {
      unsubscribe();
    }
  };
}
