import type { z } from 'zod';
import type { BridgeRequestEnvelope } from '../../../../../../shared/contract';
import { IpcBridgeError } from '../../obj/error';
import { BridgeRequestEnvelopeSchema } from '../../obj/schema';

export function parseEnvelope(raw: unknown): BridgeRequestEnvelope {
  const parsed = BridgeRequestEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    throw new IpcBridgeError({
      code: 'INVALID_SCHEMA',
      message: parsed.error.issues[0]?.message ?? 'Invalid bridge envelope',
    });
  }
  return parsed.data;
}

export function parsePayload<T>(schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new IpcBridgeError({
      code: 'INVALID_SCHEMA',
      message: parsed.error.issues[0]?.message ?? 'Invalid bridge payload',
    });
  }
  return parsed.data;
}
