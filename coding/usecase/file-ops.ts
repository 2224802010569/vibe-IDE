import crypto from 'node:crypto';
import {
  CodingError,
  type CodingActor,
  type FileReadResult,
  type FileWriteResult,
} from '../api/contract';
import {
  assertActorAllowed,
  assertFileSizeAllowed,
  assertSafePath,
} from '../api/gate';
import type { CodingPorts } from '../api/ports';
import {
  applyEol,
  detectEol,
  detectLanguageByPath,
  hasVersionConflict,
  isBinaryBytes,
  type EolStyle,
} from '../domain';
import { createLogger } from '../lib/log';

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

export class FileOps {
  private readonly ports: CodingPorts;
  private readonly getWorkspaceId: () => string;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly getWorkspaceId: () => string;
  }) {
    this.ports = params.ports;
    this.getWorkspaceId = params.getWorkspaceId;
  }

  async readFile(params: {
    readonly path: string;
    readonly actor?: CodingActor;
  }): Promise<FileReadResult> {
    const actor = params.actor ?? { kind: 'user' };
    assertActorAllowed(actor);
    const cleanPath = await assertSafePath({
      rawPath: params.path,
      fs: this.ports.fs,
    });

    const stat = await this.ports.fs.stat(cleanPath);
    if (stat.kind !== 'file') {
      throw new CodingError({
        code: 'INVALID_OPERATION',
        message: `Path is a directory: "${cleanPath}"`,
      });
    }

    assertFileSizeAllowed({ sizeBytes: stat.sizeBytes, actor });
    const bytes = await this.ports.fs.readBytes(cleanPath);
    if (isBinaryBytes(bytes)) {
      throw new CodingError({
        code: 'BINARY_FILE',
        message: `Binary file cannot be opened as text: "${cleanPath}"`,
      });
    }

    const content = new TextDecoder('utf-8').decode(bytes);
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
  }): Promise<FileWriteResult & { readonly checkpointId?: string }> {
    const actor = params.actor ?? { kind: 'user' };
    assertActorAllowed(actor);
    const cleanPath = await assertSafePath({
      rawPath: params.path,
      fs: this.ports.fs,
    });

    const text = params.eol
      ? applyEol({ text: params.content, eol: params.eol })
      : params.content;
    const bytes = new TextEncoder().encode(text);
    assertFileSizeAllowed({ sizeBytes: bytes.length, actor });

    const existed = await this.ports.fs.exists(cleanPath);
    let beforeContent: string | null = null;
    if (existed) {
      const current = await this.readFile({ path: cleanPath, actor });
      beforeContent = current.content;
      if (
        params.expectedVersion !== undefined &&
        hasVersionConflict({
          expectedVersion: params.expectedVersion,
          actualVersion: current.version,
        })
      ) {
        throw new CodingError({
          code: 'FILE_CONFLICT',
          message: `Version mismatch for "${cleanPath}"`,
        });
      }
    }

    let checkpointId: string | undefined;
    if (actor.kind === 'agent') {
      checkpointId = await this.ports.checkpoint.createBeforeMutation({
        path: cleanPath,
        beforeContent,
        actorId: actor.agentId,
      });
    }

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
      type: 'core.coding.fs.changed',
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
