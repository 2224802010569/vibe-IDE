import { isAgentDeniedPath } from '../../lib/ignore-match';
import { normalizeRelativePath } from '../../lib/path-normalize';
import {
  CODING_ERROR_CODES,
  CodingError,
  DEFAULT_LIMITS,
  validateCommandPayload,
  type CodingActor,
  type CodingLimits,
} from '../../obj';
import type { GatePort } from '../ports';

export async function assertSafePath(params: {
  readonly rawPath: string;
  readonly isInsideRoot: (relPath: string) => Promise<boolean>;
  readonly actor?: CodingActor;
  readonly allowRoot?: boolean;
}): Promise<string> {
  if (
    params.rawPath.startsWith('/') ||
    /^[a-zA-Z]:[\\/]/.test(params.rawPath)
  ) {
    throw new CodingError({
      code: CODING_ERROR_CODES.PATH_OUTSIDE_ROOT,
      message: `Absolute path is not allowed: "${params.rawPath}"`,
    });
  }

  let normalized: string;
  try {
    normalized = normalizeRelativePath(params.rawPath);
  } catch (error) {
    throw new CodingError({
      code: CODING_ERROR_CODES.PATH_OUTSIDE_ROOT,
      message: error instanceof Error ? error.message : 'Invalid path',
    });
  }

  if (normalized === '' && !params.allowRoot) {
    throw new CodingError({
      code: CODING_ERROR_CODES.INVALID_OPERATION,
      message: 'Root path is not allowed for this operation',
    });
  }

  if (params.actor?.kind === 'agent' && isAgentDeniedPath(normalized)) {
    throw new CodingError({
      code: CODING_ERROR_CODES.PERMISSION_DENIED,
      message: `Agent access denied for protected path: "${normalized}"`,
    });
  }

  const inside = await params.isInsideRoot(normalized);
  if (!inside) {
    throw new CodingError({
      code: CODING_ERROR_CODES.PATH_OUTSIDE_ROOT,
      message: `Path escapes workspace root: "${normalized}"`,
    });
  }

  return normalized;
}

export function assertFileSizeAllowed(params: {
  readonly sizeBytes: number;
  readonly actor: CodingActor;
  readonly limits?: Partial<CodingLimits>;
}): void {
  const maxAgent =
    params.limits?.maxAgentFileBytes ?? DEFAULT_LIMITS.maxAgentFileBytes;
  const maxUser =
    params.limits?.maxUserFileBytes ?? DEFAULT_LIMITS.maxUserFileBytes;
  const limit = params.actor.kind === 'agent' ? maxAgent : maxUser;

  if (params.sizeBytes > limit) {
    throw new CodingError({
      code: CODING_ERROR_CODES.FILE_TOO_LARGE,
      message: `File size ${params.sizeBytes} exceeds limit ${limit} for ${params.actor.kind}`,
    });
  }
}

export function assertActorAllowed(actor: CodingActor): void {
  if (actor.kind === 'agent' && actor.agentId.trim() === '') {
    throw new CodingError({
      code: CODING_ERROR_CODES.PERMISSION_DENIED,
      message: 'Agent actor must provide a non-empty agentId',
    });
  }
}

export function assertCommandPayloadValid(params: {
  readonly command: string;
  readonly payload: unknown;
}): void {
  const result = validateCommandPayload(params);
  if (!result.ok) {
    throw new CodingError({
      code: CODING_ERROR_CODES.INVALID_PAYLOAD,
      message: result.errors.join('; '),
    });
  }
}

export function createCodingGate(params: {
  readonly isInsideRoot: (relPath: string) => Promise<boolean>;
}): GatePort {
  return {
    assertActorAllowed,
    assertFileSizeAllowed,
    assertSafePath: (input) =>
      assertSafePath({
        rawPath: input.rawPath,
        isInsideRoot: params.isInsideRoot,
        actor: input.actor,
        allowRoot: input.allowRoot,
      }),
  };
}
