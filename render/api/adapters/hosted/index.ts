import {
  RendererError,
  type BatchOperation,
  type BridgeChannel,
  type Entry,
  type RegistryItem,
  type RendererEvent,
  type Scope,
  type VibePreloadBridge,
} from '../../contract';
import type { EventFilter, RendererPorts } from '../../ports';

let requestSeq = 0;

function nextRequestId(): string {
  requestSeq += 1;
  return `req-${Date.now()}-${requestSeq}`;
}

async function callBridge<TReq, TRes>(params: {
  readonly bridge: VibePreloadBridge;
  readonly channel: BridgeChannel;
  readonly payload: TReq;
}): Promise<TRes> {
  const response = await params.bridge.invoke<TReq, TRes>({
    channel: params.channel,
    requestId: nextRequestId(),
    payload: params.payload,
  });

  if (!response.ok) {
    throw new RendererError({
      code: response.error?.code ?? 'UNSUPPORTED_CAPABILITY',
      message:
        response.error?.message ?? `Bridge call failed: ${params.channel}`,
    });
  }
  return response.result as TRes;
}

export function createHostedPorts(bridge: VibePreloadBridge): RendererPorts {
  const listeners = new Set<{
    readonly type: RendererEvent['type'];
    readonly filter?: EventFilter;
    readonly handler: (event: RendererEvent) => void;
  }>();

  bridge.onEvent((event) => {
    for (const sub of listeners) {
      if (sub.type === event.type) {
        sub.handler(event);
      }
    }
  });

  return {
    state: {
      async get({ scope, key, defaultValue }) {
        const entries = await callBridge<
          { scope: Scope; prefixes: readonly string[] },
          readonly Entry[]
        >({
          bridge,
          channel: 'storage.snapshot',
          payload: { scope, prefixes: [key] },
        });
        const found = entries.find((e) => e.key === key);
        return found ? found.value : defaultValue;
      },
      async set({ scope, key, value }) {
        await callBridge<
          { scope: Scope; operations: readonly BatchOperation[] },
          void
        >({
          bridge,
          channel: 'storage.batch',
          payload: { scope, operations: [{ type: 'set', key, value }] },
        });
        return { key, value, updatedAt: Date.now() };
      },
      async delete({ scope, key }) {
        await callBridge<
          { scope: Scope; operations: readonly BatchOperation[] },
          void
        >({
          bridge,
          channel: 'storage.batch',
          payload: { scope, operations: [{ type: 'delete', key }] },
        });
        return true;
      },
      list: ({ scope, prefix }) =>
        callBridge({
          bridge,
          channel: 'storage.list',
          payload: { scope, prefix },
        }),
      batch: ({ scope, operations }) =>
        callBridge({
          bridge,
          channel: 'storage.batch',
          payload: { scope, operations },
        }),
      snapshot: ({ scope, prefixes }) =>
        callBridge({
          bridge,
          channel: 'storage.snapshot',
          payload: { scope, prefixes },
        }),
      activeScope: () =>
        callBridge({
          bridge,
          channel: 'scope.active',
          payload: {},
        }),
    },
    command: {
      invoke: ({ name, args }) =>
        callBridge({
          bridge,
          channel: 'command.invoke',
          payload: { name, args },
        }),
    },
    event: {
      subscribe({ type, filter, handler }) {
        const subId = nextRequestId();
        const entry = {
          type,
          filter,
          handler: handler as (event: RendererEvent) => void,
        };
        listeners.add(entry);
        void callBridge({
          bridge,
          channel: 'event.subscribe',
          payload: { subId, type, filter },
        });
        return () => {
          listeners.delete(entry);
          void callBridge({
            bridge,
            channel: 'event.unsubscribe',
            payload: { subId, type },
          });
        };
      },
    },
    registry: {
      snapshot: (params) =>
        callBridge<unknown, readonly RegistryItem[]>({
          bridge,
          channel: 'registry.snapshot',
          payload: params ?? {},
        }),
    },
  };
}
