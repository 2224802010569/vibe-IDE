import type { GateCheckInput } from '../../obj/entity';
import { PermissionGateError } from '../../obj/error';
import { GateCheckInputSchema } from '../../obj/schema';

export function parseGateCheckInput(input: GateCheckInput): GateCheckInput {
  const parsed = GateCheckInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new PermissionGateError({
      code: 'INVALID_SCHEMA',
      message: parsed.error.issues[0]?.message ?? 'Invalid gate check input',
    });
  }
  return parsed.data;
}
