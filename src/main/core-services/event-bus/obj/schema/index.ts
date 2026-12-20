import { z } from 'zod';

export const ScopeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('app') }),
  z.object({ kind: z.literal('workspace'), workspaceId: z.string().min(1) }),
]);

export const EventFilterSchema = z
  .object({
    scope: ScopeSchema.optional(),
    owner: z.string().min(1).optional(),
    keyPrefix: z.string().min(1).optional(),
  })
  .optional();

export const BusEventSchema = z
  .object({
    type: z.string().min(1),
    owner: z.string().min(1).optional(),
    scope: ScopeSchema.optional(),
    keys: z.array(z.string()).readonly().optional(),
    timestamp: z.number().optional(),
  })
  .passthrough();

export const PublishParamsSchema = z.object({
  owner: z.string().min(1),
  event: BusEventSchema,
});
