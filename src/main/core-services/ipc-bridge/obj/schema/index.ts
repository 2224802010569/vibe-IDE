import { z } from 'zod';
import { BRIDGE_CHANNEL_NAMES } from '../const';

export const BridgeRequestEnvelopeSchema = z.object({
  channel: z.enum(BRIDGE_CHANNEL_NAMES),
  requestId: z.string().min(1),
  payload: z.unknown(),
});

export const ScopePayloadSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('app') }),
  z.object({ kind: z.literal('workspace'), workspaceId: z.string().min(1) }),
]);

export const StorageSnapshotPayloadSchema = z.object({
  scope: ScopePayloadSchema,
  prefixes: z.array(z.string()).readonly().optional(),
});

export const StorageListPayloadSchema = z.object({
  scope: ScopePayloadSchema,
  prefix: z.string().optional(),
});

export const StorageBatchPayloadSchema = z.object({
  scope: ScopePayloadSchema,
  operations: z
    .array(
      z.union([
        z.object({
          type: z.literal('set'),
          key: z.string().min(1),
          value: z.unknown(),
        }),
        z.object({
          type: z.literal('delete'),
          key: z.string().min(1),
        }),
      ]),
    )
    .readonly(),
});

export const CommandInvokePayloadSchema = z.object({
  name: z.string().min(1),
  args: z.unknown().optional(),
});

export const EventSubscribePayloadSchema = z.object({
  subId: z.string().min(1),
  type: z.string().min(1),
  filter: z.record(z.string(), z.unknown()).optional(),
});

export const EventUnsubscribePayloadSchema = z.object({
  subId: z.string().min(1),
});
