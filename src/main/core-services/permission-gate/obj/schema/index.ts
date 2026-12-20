import { z } from 'zod';
import { GATE_ACTIONS } from '../const';

export const GateCheckInputSchema = z.object({
  owner: z.string().min(1),
  action: z.enum(GATE_ACTIONS),
  target: z.string().min(1),
});
