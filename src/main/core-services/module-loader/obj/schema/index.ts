import { z } from 'zod';
import { MODULE_RUNTIMES } from '../const';

export const ModuleManifestSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  apiVersion: z.number().int().positive(),
  runtime: z.enum(MODULE_RUNTIMES),
  provides: z.array(z.string().min(1)).readonly(),
  requires: z.array(z.string().min(1)).readonly(),
  optional: z.array(z.string().min(1)).readonly().optional(),
  permissions: z.array(z.string().min(1)).readonly().optional(),
  entry: z.string().min(1).optional(),
});
