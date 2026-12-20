import { z } from 'zod';
import { REGISTRY_KINDS } from '../const';

export const RegisterEntrySchema = z.object({
  kind: z.enum(REGISTRY_KINDS),
  name: z.string().min(1),
  owner: z.string().min(1),
  schema: z.record(z.string(), z.unknown()).optional(),
});

export const CommandInvokeSchema = z.object({
  owner: z.string().min(1).optional(),
  name: z.string().min(1),
  args: z.unknown().optional(),
});
