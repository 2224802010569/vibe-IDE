import { isOwnerNamespaceValid } from '../../domain';
import type { CommandInvokeInput, RegisterEntryInput } from '../../obj/entity';
import { CommandRegistryError } from '../../obj/error';
import { CommandInvokeSchema, RegisterEntrySchema } from '../../obj/schema';

export function assertValidRegisterInput(
  input: RegisterEntryInput,
): RegisterEntryInput {
  const parsed = RegisterEntrySchema.safeParse(input);
  if (!parsed.success) {
    throw new CommandRegistryError({
      code: 'INVALID_SCHEMA',
      message: parsed.error.issues[0]?.message ?? 'Invalid registry entry',
    });
  }
  if (
    !isOwnerNamespaceValid({
      owner: parsed.data.owner,
      name: parsed.data.name,
    })
  ) {
    throw new CommandRegistryError({
      code: 'INVALID_NAMESPACE',
      message: `Owner "${parsed.data.owner}" cannot register "${parsed.data.name}"`,
    });
  }
  if (parsed.data.kind === 'command' && !input.handler) {
    throw new CommandRegistryError({
      code: 'INVALID_SCHEMA',
      message: `Command "${parsed.data.name}" requires a handler`,
    });
  }
  return input;
}

export function assertValidInvokeInput(
  input: CommandInvokeInput,
): CommandInvokeInput {
  const parsed = CommandInvokeSchema.safeParse(input);
  if (!parsed.success) {
    throw new CommandRegistryError({
      code: 'INVALID_SCHEMA',
      message:
        parsed.error.issues[0]?.message ?? 'Invalid command invoke input',
    });
  }
  return parsed.data;
}
