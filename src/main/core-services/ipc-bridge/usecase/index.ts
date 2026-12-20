import {
  RendererError,
  type BridgeChannel,
  type BridgeResponseEnvelope,
  type Entry,
  type RegistryKind,
  type RendererEvent,
} from '../../../../../shared/contract';
import { createLogger } from '../../../../../shared/log';
import type { IpcBridgeService } from '../api/contract';
import { parseEnvelope, parsePayload } from '../api/gate';
import type {
  BridgeEventBusPort,
  BridgeRegistryPort,
  BridgeScopePort,
  BridgeStoragePort,
} from '../api/ports';
import { IPC_CHANNELS } from '../obj/const';
import type { IpcSender } from '../obj/entity';
import { IpcBridgeError } from '../obj/error';
import {
  CommandInvokePayloadSchema,
  EventSubscribePayloadSchema,
  EventUnsubscribePayloadSchema,
  StorageBatchPayloadSchema,
  StorageListPayloadSchema,
  StorageSnapshotPayloadSchema,
} from '../obj/schema';

const log = createLogger({
  task: 'ipc',
  module: 'ipc-bridge',
  file: 'usecase',
});

export interface IpcBridgeOptions {
  readonly storage: BridgeStoragePort;
  readonly registry: BridgeRegistryPort;
  readonly eventBus: BridgeEventBusPort;
  readonly scope: BridgeScopePort;
}

type ChannelHandler = (params: {
  readonly sender: IpcSender;
  readonly payload: unknown;
}) => Promise<unknown> | unknown;

export function createIpcBridgeService(
  options: IpcBridgeOptions,
): IpcBridgeService {
  const senderSubs = new Map<number, Map<string, () => void>>();
  const registeredSenders = new Set<number>();

  const cleanupSender = (senderId: number): void => {
    const subs = senderSubs.get(senderId);
    if (subs) {
      for (const unsub of subs.values()) {
        unsub();
      }
      senderSubs.delete(senderId);
    }
    registeredSenders.delete(senderId);
  };

  const ensureSenderTracked = (sender: IpcSender): void => {
    if (registeredSenders.has(sender.id)) {
      return;
    }
    registeredSenders.add(sender.id);
    sender.onDestroyed?.(() => cleanupSender(sender.id));
  };

  const handlers: Partial<Record<BridgeChannel, ChannelHandler>> = {
    'storage.snapshot': ({ payload }) => {
      const { scope, prefixes } = parsePayload(
        StorageSnapshotPayloadSchema,
        payload,
      );
      if (!prefixes || prefixes.length === 0) {
        return options.storage.list({ scope });
      }
      const seen = new Map<string, Entry>();
      for (const prefix of prefixes) {
        for (const entry of options.storage.list({ scope, prefix })) {
          seen.set(entry.key, entry);
        }
      }
      return Array.from(seen.values());
    },

    'storage.list': ({ payload }) => {
      const { scope, prefix } = parsePayload(StorageListPayloadSchema, payload);
      return options.storage.list({ scope, prefix });
    },

    'storage.batch': ({ payload }) => {
      const { scope, operations } = parsePayload(
        StorageBatchPayloadSchema,
        payload,
      );
      options.storage.batch({ scope, operations });
    },

    'scope.active': () => options.scope.getActiveScopes(),

    'registry.snapshot': ({ payload }) => {
      const query =
        payload && typeof payload === 'object'
          ? (payload as { readonly kind?: RegistryKind })
          : undefined;
      return options.registry.snapshot(query);
    },

    'command.invoke': ({ payload }) => {
      const { name, args } = parsePayload(CommandInvokePayloadSchema, payload);
      return options.registry.invoke({
        owner: 'core.renderer',
        name,
        args,
      });
    },

    'event.subscribe': ({ sender, payload }) => {
      ensureSenderTracked(sender);
      const { subId, type, filter } = parsePayload(
        EventSubscribePayloadSchema,
        payload,
      );
      let subs = senderSubs.get(sender.id);
      if (!subs) {
        subs = new Map();
        senderSubs.set(sender.id, subs);
      }
      subs.get(subId)?.();
      const unsub = options.eventBus.subscribe({
        type,
        filter,
        handler: (event) => {
          sender.send(IPC_CHANNELS.EVENT_PUSH, event as RendererEvent);
        },
      });
      subs.set(subId, unsub);
    },

    'event.unsubscribe': ({ sender, payload }) => {
      const { subId } = parsePayload(EventUnsubscribePayloadSchema, payload);
      const subs = senderSubs.get(sender.id);
      const unsub = subs?.get(subId);
      if (unsub) {
        unsub();
        subs?.delete(subId);
      }
    },
  };

  return {
    async handleInvoke({
      sender,
      rawEnvelope,
    }): Promise<BridgeResponseEnvelope> {
      let requestId = 'unknown';
      try {
        const envelope = parseEnvelope(rawEnvelope);
        requestId = envelope.requestId;
        const handler = handlers[envelope.channel];
        if (!handler) {
          throw new IpcBridgeError({
            code: 'UNSUPPORTED_CAPABILITY',
            message: `Unsupported bridge channel: "${envelope.channel}"`,
          });
        }
        const result = await handler({ sender, payload: envelope.payload });
        return { requestId, ok: true, result };
      } catch (error) {
        const code =
          error instanceof RendererError
            ? error.code
            : 'UNSUPPORTED_CAPABILITY';
        const message = error instanceof Error ? error.message : String(error);
        log('bridge invoke failed', { requestId, code, message });
        return {
          requestId,
          ok: false,
          error: { code, message },
        };
      }
    },

    cleanupSender,

    dispose() {
      for (const senderId of Array.from(senderSubs.keys())) {
        cleanupSender(senderId);
      }
    },
  };
}
