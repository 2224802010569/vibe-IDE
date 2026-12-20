import { normalizeRelativePath } from '../../lib/path-normalize';
import { CodingError, type CodingActor } from '../contract';
import type { FsPort } from '../ports';

export const MAX_USER_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_AGENT_FILE_BYTES = 1 * 1024 * 1024;

export async function assertSafePath(params: {
  readonly rawPath: string;
  readonly fs: FsPort;
  readonly allowRoot?: boolean;
}): Promise<string> {
  if (
    params.rawPath.startsWith('/') ||
    /^[a-zA-Z]:[\\/]/.test(params.rawPath)
  ) {
    throw new CodingError({
      code: 'PATH_OUTSIDE_ROOT',
      message: `Absolute path is not allowed: "${params.rawPath}"`,
    });
  }

  let normalized: string;
  try {
    normalized = normalizeRelativePath(params.rawPath);
  } catch (error) {
    throw new CodingError({
      code: 'PATH_OUTSIDE_ROOT',
      message: error instanceof Error ? error.message : 'Invalid path',
    });
  }

  if (normalized === '' && !params.allowRoot) {
    throw new CodingError({
      code: 'INVALID_OPERATION',
      message: 'Root path is not allowed for this operation',
    });
  }

  const inside = await params.fs.isInsideRoot(normalized);
  if (!inside) {
    throw new CodingError({
      code: 'PATH_OUTSIDE_ROOT',
      message: `Path escapes workspace root: "${normalized}"`,
    });
  }

  return normalized;
}

export function assertFileSizeAllowed(params: {
  readonly sizeBytes: number;
  readonly actor: CodingActor;
}): void {
  const limit =
    params.actor.kind === 'agent' ? MAX_AGENT_FILE_BYTES : MAX_USER_FILE_BYTES;
  if (params.sizeBytes > limit) {
    throw new CodingError({
      code: 'FILE_TOO_LARGE',
      message: `File size ${params.sizeBytes} exceeds limit ${limit} for ${params.actor.kind}`,
    });
  }
}

export function assertActorAllowed(actor: CodingActor): void {
  if (actor.kind === 'agent' && actor.agentId.trim() === '') {
    throw new CodingError({
      code: 'PERMISSION_DENIED',
      message: 'Agent actor must provide a non-empty agentId',
    });
  }
}
