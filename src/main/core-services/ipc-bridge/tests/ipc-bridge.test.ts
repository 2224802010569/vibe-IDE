import assert from 'node:assert/strict';
import test from 'node:test';
import { createIpcBridgeService } from '../index';
import type { IpcSender } from '../obj/entity';

test('ipc.invoke routes storage/registry/command and ipc.subscribe pushes events', async () => {
  const pushed: unknown[] = [];
  const handlers = new Set<(event: unknown) => void>();

  const bridge = createIpcBridgeService({
    storage: {
      list: () => [{ key: 'core.coding.tabs', value: [], updatedAt: 1 }],
      batch: () => {},
    },
    registry: {
      snapshot: () => [{ kind: 'command', name: 'ext.a.run', owner: 'ext.a' }],
      invoke: async <T = unknown>({
        name,
        args,
      }: {
        readonly name: string;
        readonly args?: unknown;
      }) => ({ name, args }) as T,
    },
    eventBus: {
      subscribe: ({ handler }) => {
        handlers.add(handler);
        return () => handlers.delete(handler);
      },
    },
    scope: {
      getActiveScopes: () => [{ kind: 'app' }],
    },
  });

  const sender: IpcSender = {
    id: 1,
    send: (_ch, payload) => pushed.push(payload),
  };

  const snapRes = await bridge.handleInvoke({
    sender,
    rawEnvelope: {
      channel: 'storage.snapshot',
      requestId: 'r1',
      payload: { scope: { kind: 'app' } },
    },
  });
  assert.equal(snapRes.ok, true);
  assert.equal((snapRes.result as unknown[]).length, 1);

  const subRes = await bridge.handleInvoke({
    sender,
    rawEnvelope: {
      channel: 'event.subscribe',
      requestId: 'r2',
      payload: { subId: 's1', type: 'storage.changed' },
    },
  });
  assert.equal(subRes.ok, true);

  for (const h of handlers) {
    h({
      type: 'storage.changed',
      scope: { kind: 'app' },
      keys: [],
      reason: 'set',
      timestamp: 1,
    });
  }
  assert.equal(pushed.length, 1);

  bridge.dispose();
});
