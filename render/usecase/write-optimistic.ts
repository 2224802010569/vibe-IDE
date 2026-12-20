import type { Scope, UiNotifyEvent } from '../api/contract';
import { assertAccess } from '../api/gate';
import type { RendererPorts } from '../api/ports';
import type { KvMirror } from '../data/kv-mirror';
import { createKeyedDebouncer } from '../lib/debounce';
import { createRendererLogger } from '../lib/log';

const log = createRendererLogger({
  task: 'write',
  module: 'renderer',
  file: 'write-optimistic',
});

export function createWriteOptimistic(params: {
  readonly ports: RendererPorts;
  readonly mirror: KvMirror;
  readonly debounceMs?: number;
  readonly onNotify?: (event: UiNotifyEvent) => void;
}) {
  const debouncer = createKeyedDebouncer<string>({
    delayMs: params.debounceMs ?? 80,
  });

  const commitWrite = async (input: {
    readonly scope: Scope;
    readonly key: string;
    readonly value: unknown;
    readonly previousValue: unknown;
  }): Promise<void> => {
    try {
      await params.ports.state.batch({
        scope: input.scope,
        operations: [{ type: 'set', key: input.key, value: input.value }],
      });
    } catch (error) {
      if (input.previousValue === undefined) {
        params.mirror.apply({ scope: input.scope, deletes: [input.key] });
      } else {
        params.mirror.apply({
          scope: input.scope,
          entries: [
            {
              key: input.key,
              value: input.previousValue,
              updatedAt: Date.now(),
            },
          ],
        });
      }
      log('write rejected, rolled back mirror', { key: input.key, error });
      params.onNotify?.({
        type: 'ui.notify',
        level: 'error',
        message: `Failed to save "${input.key}"`,
        timestamp: Date.now(),
      });
    }
  };

  return function writeOptimistic(input: {
    readonly scope: Scope;
    readonly key: string;
    readonly value: unknown;
    readonly owner?: string;
  }): void {
    const owner = input.owner ?? 'core.ui';
    assertAccess({ owner, action: 'state.write', target: input.key });

    const previousValue = params.mirror.read({
      scope: input.scope,
      key: input.key,
    });

    params.mirror.apply({
      scope: input.scope,
      entries: [{ key: input.key, value: input.value, updatedAt: Date.now() }],
    });

    const scopeKey =
      input.scope.kind === 'app'
        ? 'app'
        : `workspace:${input.scope.workspaceId}`;
    debouncer.schedule({
      key: `${scopeKey}:${input.key}`,
      fn: () => {
        void commitWrite({
          scope: input.scope,
          key: input.key,
          value: input.value,
          previousValue,
        });
      },
    });
  };
}
