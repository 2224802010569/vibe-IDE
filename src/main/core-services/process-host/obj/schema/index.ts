import { z } from 'zod';
import { PROCESS_KINDS } from '../const';

export const SpawnProcessSchema = z.object({
  owner: z.string().min(1),
  kind: z.enum(PROCESS_KINDS),
  command: z.string().min(1),
  args: z.array(z.string()).readonly().optional(),
  cwd: z.string().min(1).optional(),
  env: z.record(z.string(), z.string()).optional(),
  autoRestart: z.boolean().optional(),
  withHandshake: z.boolean().optional(),
});
