import type { CodingPorts, GatePort, UiStatePort } from '../api/ports';
import { canMoveNode, sortTreeNodes } from '../domain';
import { isIgnoredPath } from '../lib/ignore-match';
import { createLogger } from '../lib/log';
import { getBaseName, joinRelativePath } from '../lib/path-normalize';
import {
  CODING_ERROR_CODES,
  CodingError,
  EVENTS,
  type CodingActor,
  type TreeNode,
  type TreeNodeKind,
} from '../obj';

const log = createLogger({
  task: 'tree',
  module: 'coding',
  file: 'tree-ops.ts',
});

export interface TreeMutationHooks {
  readonly recordSelfMutation?: (relPath: string) => void;
  readonly onRenamed?: (params: {
    readonly fromPath: string;
    readonly toPath: string;
  }) => void;
  readonly onDeleted?: (relPath: string) => void;
}

export class TreeOps {
  private readonly ports: CodingPorts;
  private readonly gate: GatePort;
  private readonly uiState: UiStatePort;
  private readonly getWorkspaceId: () => string;
  private readonly hooks: TreeMutationHooks;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly gate: GatePort;
    readonly uiState: UiStatePort;
    readonly getWorkspaceId: () => string;
    readonly hooks?: TreeMutationHooks;
  }) {
    this.ports = params.ports;
    this.gate = params.gate;
    this.uiState = params.uiState;
    this.getWorkspaceId = params.getWorkspaceId;
    this.hooks = params.hooks ?? {};
  }

  async listChildren(params: {
    readonly dirPath?: string;
    readonly actor?: CodingActor;
    readonly ignorePatterns?: readonly string[];
  }): Promise<readonly TreeNode[]> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanDir = await this.gate.assertSafePath({
      rawPath: params.dirPath ?? '',
      actor,
      allowRoot: true,
    });

    const entries = await this.ports.fs.readdir(cleanDir);
    const nodes: TreeNode[] = [];
    for (const entry of entries) {
      const childPath = joinRelativePath({
        parent: cleanDir,
        name: entry.name,
      });
      if (
        isIgnoredPath({ relPath: childPath, patterns: params.ignorePatterns })
      ) {
        continue;
      }
      nodes.push({
        path: childPath,
        name: entry.name,
        kind: entry.kind,
        sizeBytes: entry.sizeBytes,
        mtimeMs: entry.mtimeMs,
      });
    }
    return sortTreeNodes(nodes);
  }

  getExpanded(workspaceId?: string): readonly string[] {
    return this.uiState.getExpanded(workspaceId ?? this.getWorkspaceId());
  }

  toggleExpand(params: {
    readonly dirPath: string;
    readonly expanded: boolean;
    readonly workspaceId?: string;
  }): readonly string[] {
    const wsId = params.workspaceId ?? this.getWorkspaceId();
    const current = new Set(this.uiState.getExpanded(wsId));
    if (params.expanded) {
      current.add(params.dirPath);
    } else {
      current.delete(params.dirPath);
    }
    const next = Array.from(current).sort();
    this.uiState.setExpanded({ workspaceId: wsId, expanded: next });
    return next;
  }

  async createNode(params: {
    readonly path: string;
    readonly kind: TreeNodeKind;
    readonly actor?: CodingActor;
  }): Promise<string> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanPath = await this.gate.assertSafePath({
      rawPath: params.path,
      actor,
    });

    if (await this.ports.fs.exists(cleanPath)) {
      throw new CodingError({
        code: CODING_ERROR_CODES.INVALID_OPERATION,
        message: `Path already exists: "${cleanPath}"`,
      });
    }

    this.hooks.recordSelfMutation?.(cleanPath);
    if (params.kind === 'dir') {
      await this.ports.fs.mkdir(cleanPath);
    } else if (actor.kind === 'agent') {
      const cpId = await this.ports.checkpoint.createBeforeMutation({
        path: cleanPath,
        beforeContent: null,
        actorId: actor.agentId,
      });
      await this.ports.fs.writeAtomic({
        relPath: cleanPath,
        bytes: new Uint8Array(),
      });
      await this.ports.checkpoint.recordAfterMutation({
        checkpointId: cpId,
        afterContent: '',
      });
    } else {
      await this.ports.fs.writeAtomic({
        relPath: cleanPath,
        bytes: new Uint8Array(),
      });
    }

    this.ports.eventBus.emit({
      type: EVENTS.FS_CHANGED,
      workspaceId: this.getWorkspaceId(),
      changes: [{ path: cleanPath, kind: 'create' }],
      timestamp: Date.now(),
    });
    log(`created ${params.kind} ${cleanPath}`);
    return cleanPath;
  }

  async renameNode(params: {
    readonly fromPath: string;
    readonly toPath: string;
    readonly overwrite?: boolean;
    readonly actor?: CodingActor;
  }): Promise<void> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanFrom = await this.gate.assertSafePath({
      rawPath: params.fromPath,
      actor,
    });
    const cleanTo = await this.gate.assertSafePath({
      rawPath: params.toPath,
      actor,
    });

    const stat = await this.ports.fs.stat(cleanFrom);
    if (actor.kind === 'agent' && stat.kind === 'dir') {
      throw new CodingError({
        code: CODING_ERROR_CODES.PERMISSION_DENIED,
        message: `Agent cannot rename directory: "${cleanFrom}"`,
      });
    }

    if (!params.overwrite && (await this.ports.fs.exists(cleanTo))) {
      throw new CodingError({
        code: CODING_ERROR_CODES.INVALID_OPERATION,
        message: `Destination already exists: "${cleanTo}"`,
      });
    }

    this.hooks.recordSelfMutation?.(cleanFrom);
    this.hooks.recordSelfMutation?.(cleanTo);
    await this.ports.fs.rename({ fromPath: cleanFrom, toPath: cleanTo });
    this.syncExpandedOnRename({ fromPath: cleanFrom, toPath: cleanTo });
    this.hooks.onRenamed?.({ fromPath: cleanFrom, toPath: cleanTo });

    this.ports.eventBus.emit({
      type: EVENTS.FS_CHANGED,
      workspaceId: this.getWorkspaceId(),
      changes: [
        { path: cleanFrom, kind: 'delete' },
        { path: cleanTo, kind: 'create' },
      ],
      timestamp: Date.now(),
    });
    log(`renamed ${cleanFrom} -> ${cleanTo}`);
  }

  async moveNode(params: {
    readonly fromPath: string;
    readonly targetDirPath: string;
    readonly overwrite?: boolean;
    readonly actor?: CodingActor;
  }): Promise<string> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanFrom = await this.gate.assertSafePath({
      rawPath: params.fromPath,
      actor,
    });
    const cleanTargetDir = await this.gate.assertSafePath({
      rawPath: params.targetDirPath,
      actor,
      allowRoot: true,
    });

    const check = canMoveNode({
      sourcePath: cleanFrom,
      targetDirPath: cleanTargetDir,
    });
    if (!check.ok) {
      throw new CodingError({
        code: CODING_ERROR_CODES.INVALID_OPERATION,
        message: check.reason ?? 'Invalid move operation',
      });
    }

    const destPath = joinRelativePath({
      parent: cleanTargetDir,
      name: getBaseName(cleanFrom),
    });
    await this.renameNode({
      fromPath: cleanFrom,
      toPath: destPath,
      overwrite: params.overwrite,
      actor,
    });
    return destPath;
  }

  async deleteNode(params: {
    readonly path: string;
    readonly actor?: CodingActor;
  }): Promise<{ readonly checkpointId?: string }> {
    const actor = params.actor ?? { kind: 'user' };
    this.gate.assertActorAllowed(actor);
    const cleanPath = await this.gate.assertSafePath({
      rawPath: params.path,
      actor,
    });

    const stat = await this.ports.fs.stat(cleanPath);
    if (actor.kind === 'agent' && stat.kind === 'dir') {
      throw new CodingError({
        code: CODING_ERROR_CODES.PERMISSION_DENIED,
        message: `Agent cannot delete directory without tree checkpoint: "${cleanPath}"`,
      });
    }

    let checkpointId: string | undefined;
    if (actor.kind === 'agent' && stat.kind === 'file') {
      const bytes = await this.ports.fs.readBytes(cleanPath);
      checkpointId = await this.ports.checkpoint.createBeforeMutation({
        path: cleanPath,
        beforeContent: new TextDecoder('utf-8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(bytes),
        actorId: actor.agentId,
      });
    }

    this.hooks.recordSelfMutation?.(cleanPath);
    await this.ports.fs.trash(cleanPath);
    if (checkpointId) {
      await this.ports.checkpoint.recordAfterMutation({
        checkpointId,
        afterContent: null,
      });
    }

    this.syncExpandedOnDelete(cleanPath);
    this.hooks.onDeleted?.(cleanPath);

    this.ports.eventBus.emit({
      type: EVENTS.FS_CHANGED,
      workspaceId: this.getWorkspaceId(),
      changes: [{ path: cleanPath, kind: 'delete' }],
      timestamp: Date.now(),
    });
    log(`trashed ${cleanPath}`);
    return { checkpointId };
  }

  private syncExpandedOnRename(params: {
    readonly fromPath: string;
    readonly toPath: string;
  }): void {
    const wsId = this.getWorkspaceId();
    const prefix = `${params.fromPath}/`;
    const next = this.uiState.getExpanded(wsId).map((dir) => {
      if (dir === params.fromPath) {
        return params.toPath;
      }
      if (dir.startsWith(prefix)) {
        return `${params.toPath}/${dir.slice(prefix.length)}`;
      }
      return dir;
    });
    this.uiState.setExpanded({ workspaceId: wsId, expanded: next });
  }

  private syncExpandedOnDelete(targetPath: string): void {
    const wsId = this.getWorkspaceId();
    const prefix = `${targetPath}/`;
    const next = this.uiState
      .getExpanded(wsId)
      .filter((dir) => dir !== targetPath && !dir.startsWith(prefix));
    this.uiState.setExpanded({ workspaceId: wsId, expanded: next });
  }
}
