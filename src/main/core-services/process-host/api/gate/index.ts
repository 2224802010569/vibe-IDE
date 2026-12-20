import type { SpawnProcessInput } from '../../obj/entity';
import { ProcessHostError } from '../../obj/error';
import { SpawnProcessSchema } from '../../obj/schema';
import type { ProcessGatePort } from '../ports';

export function assertValidSpawnInput(params: {
  readonly input: SpawnProcessInput;
  readonly gate?: ProcessGatePort;
}): SpawnProcessInput {
  const parsed = SpawnProcessSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ProcessHostError({
      code: 'INVALID_SCHEMA',
      message: parsed.error.issues[0]?.message ?? 'Invalid spawn process input',
    });
  }
  if (params.gate) {
    params.gate.assertSpawnAllowed({
      owner: parsed.data.owner,
      command: parsed.data.command,
    });
  }
  return parsed.data;
}
