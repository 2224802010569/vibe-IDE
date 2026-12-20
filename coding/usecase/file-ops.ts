import crypto from 'node:crypto';
import type { CodingPorts, GatePort, UiStatePort } from '../api/ports';
import {
  applyEol,
  detectEol,
  detectLanguageByPath,
  hasVersionConflict,
  isBinaryBytes,
} from '../domain';
import { createLogger } from '../lib/log';
import {
  CODING_ERROR_CODES,
  CodingError,
  EVENTS,
  type CodingActor,
  type EolStyle,
  type FileReadResult,
  type FileWriteResult,
} from '../obj';

const log = createLogger({
  task: 'file',
  module: 'coding',
  file: 'file-ops.ts',
});

function computeVersion(params: {
  readonly bytes: Uint8Array;
  readonly mtimeMs: number;
}): string {
  const hash = crypto
    .createHash('sha256')
    .update(params.bytes)
    .digest('hex')
    .slice(0, 16);
  return `${Math.trunc(params.mtimeMs)}:${hash}`;
}

function decodeStrictUtf8(params: {
  readonly bytes: Uint8Array;
  readonly path: string;
}): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      params.bytes,
    );
  } catch {
    throw new CodingError({
      code: CODING_ERROR_CODES.BINARY_FILE,
      message: `File is not valid UTF-8: "${params.path}"`,
    });
  }
}

export class FileOps {
  private readonly ports: CodingPorts;
  private readonly gate: GatePort;
  private readonly uiState: UiStatePort;
  private readonly getWorkspaceId: () => string;
  private readonly recordSelfMutation?: (relPath: string) => void;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly gate: GatePort;
    readonly uiState: UiStatePort;
    readonly getWorkspaceId: () => string;
    readonly recordSelfMutation?: (relPath: string) => void;
  }) {
    this.ports = params.ports;
    this.gate = params.gate;
    this.uiState = params.uiState;
    this.getWorkspaceId = params.getWorkspaceId;
    this.recordSelfMutation = params.recordSelfMutation;
  }

  async readFile(params: {
    readonly path: string;
    readonly actor?: CodingActor;
  }): Promise<FileReadResult> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanPath = await this.gate.assertSafePath({
      rawPath: params.path,
      actor,
    });

    const stat = await this.ports.fs.stat(cleanPath);
    if (stat.kind !== 'file') {
      throw new CodingError({
        code: CODING_ERROR_CODES.INVALID_OPERATION,
        message: `Path is a directory: "${cleanPath}"`,
      });
    }

    const limits = this.uiState.getLimits(this.getWorkspaceId());
    this.gate.assertFileSizeAllowed({
      sizeBytes: stat.sizeBytes,
      actor,
      limits,
    });

    const bytes = await this.ports.fs.readBytes(cleanPath);
    if (isBinaryBytes(bytes)) {
      throw new CodingError({
        code: CODING_ERROR_CODES.BINARY_FILE,
        message: `Binary file cannot be opened as text: "${cleanPath}"`,
      });
    }

    const content = decodeStrictUtf8({ bytes, path: cleanPath });
    return {
      path: cleanPath,
      content,
      version: computeVersion({ bytes, mtimeMs: stat.mtimeMs }),
      eol: detectEol(content),
      language: detectLanguageByPath(cleanPath),
      sizeBytes: stat.sizeBytes,
    };
  }

  async writeFile(params: {
    readonly path: string;
    readonly content: string;
    readonly expectedVersion?: string;
    readonly eol?: EolStyle;
    readonly actor?: CodingActor;
  }): Promise<FileWriteResult> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanPath = await this.gate.assertSafePath({
      rawPath: params.path,
      actor,
    });

    const existed = await this.ports.fs.exists(cleanPath);
    let beforeContent: string | null = null;
    let targetEol: EolStyle | undefined = params.eol;

    if (existed) {
      if (actor.kind === 'agent' && params.expectedVersion === undefined) {
        throw new CodingError({
          code: CODING_ERROR_CODES.FILE_CONFLICT,
          message: `Agent write requires expectedVersion for existing file: "${cleanPath}"`,
        });
      }
      const current = await this.readFile({ path: cleanPath, actor });
      beforeContent = current.content;
      targetEol = params.eol ?? current.eol;
      if (
        params.expectedVersion !== undefined &&
        hasVersionConflict({
          expectedVersion: params.expectedVersion,
          actualVersion: current.version,
        })
      ) {
        throw new CodingError({
          code: CODING_ERROR_CODES.FILE_CONFLICT,
          message: `Version mismatch for "${cleanPath}"`,
        });
      }
    }

    const text = targetEol
      ? applyEol({ text: params.content, eol: targetEol })
      : params.content;
    const bytes = new TextEncoder().encode(text);
    const limits = this.uiState.getLimits(this.getWorkspaceId());
    this.gate.assertFileSizeAllowed({
      sizeBytes: bytes.length,
      actor,
      limits,
    });

    let checkpointId: string | undefined;
    if (actor.kind === 'agent') {
      checkpointId = await this.ports.checkpoint.createBeforeMutation({
        path: cleanPath,
        beforeContent,
        actorId: actor.agentId,
      });
    }

    this.recordSelfMutation?.(cleanPath);
    await this.ports.fs.writeAtomic({ relPath: cleanPath, bytes });
    const nextStat = await this.ports.fs.stat(cleanPath);
    const version = computeVersion({ bytes, mtimeMs: nextStat.mtimeMs });

    if (checkpointId) {
      await this.ports.checkpoint.recordAfterMutation({
        checkpointId,
        afterContent: text,
      });
    }

    this.ports.eventBus.emit({
      type: EVENTS.FS_CHANGED,
      workspaceId: this.getWorkspaceId(),
      changes: [{ path: cleanPath, kind: existed ? 'update' : 'create' }],
      timestamp: Date.now(),
    });

    log(`wrote file ${cleanPath}`, { sizeBytes: bytes.length });
    return {
      path: cleanPath,
      version,
      sizeBytes: bytes.length,
      checkpointId,
    };
  }
}
