import { CodingError, type CodingActor } from '../api/contract';
import { assertActorAllowed, assertSafePath } from '../api/gate';
import type { CodingPorts } from '../api/ports';
import type { CodingUiStateStore } from '../data/ui-state';
import {
  canMoveNode,
  sortTreeNodes,
  type TreeNode,
  type TreeNodeKind,
} from '../domain';
import { isIgnoredPath } from '../lib/ignore-match';
import { createLogger } from '../lib/log';
import { getBaseName, joinRelativePath } from '../lib/path-normalize';

const log = createLogger({
  task: 'tree',
  module: 'coding',
  file: 'tree-ops.ts',
});

export class TreeOps {
  private readonly ports: CodingPorts;
  private readonly uiState: CodingUiStateStore;
  private readonly getWorkspaceId: () => string;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly uiState: CodingUiStateStore;
    readonly getWorkspaceId: () => string;
  }) {
    this.ports = params.ports;
    this.uiState = params.uiState;
    this.getWorkspaceId = params.getWorkspaceId;
  }

  async listChildren(params: {
    readonly dirPath?: string;
    readonly actor?: CodingActor;
    readonly ignorePatterns?: readonly string[];
  }): Promise<readonly TreeNode[]> {
    const actor = params.actor ?? { kind: 'user' };
    assertActorAllowed(actor);
    const cleanDir = await assertSafePath({
      rawPath: params.dirPath ?? '',
      fs: this.ports.fs,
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
    assertActorAllowed(actor);
    const cleanPath = await assertSafePath({
      rawPath: params.path,
      fs: this.ports.fs,
    });

    if (await this.ports.fs.exists(cleanPath)) {
      throw new CodingError({
        code: 'INVALID_OPERATION',
        message: `Path already exists: "${cleanPath}"`,
      });
    }

    if (params.kind === 'dir') {
      await this.ports.fs.mkdir(cleanPath);
    } else {
      if (actor.kind === 'agent') {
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
    }

    this.ports.eventBus.emit({
      type: 'core.coding.fs.changed',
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
    readonly actor?: CodingActor;
  }): Promise<void> {
    const actor = params.actor ?? { kind: 'user' };
    assertActorAllowed(actor);
    const cleanFrom = await assertSafePath({
      rawPath: params.fromPath,
      fs: this.ports.fs,
    });
    const cleanTo = await assertSafePath({
      rawPath: params.toPath,
      fs: this.ports.fs,
    });

    await this.ports.fs.rename({ fromPath: cleanFrom, toPath: cleanTo });
    this.ports.eventBus.emit({
      type: 'core.coding.fs.changed',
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
    readonly actor?: CodingActor;
  }): Promise<string> {
    const actor = params.actor ?? { kind: 'user' };
    assertActorAllowed(actor);
    const cleanFrom = await assertSafePath({
      rawPath: params.fromPath,
      fs: this.ports.fs,
    });
    const cleanTargetDir = await assertSafePath({
      rawPath: params.targetDirPath,
      fs: this.ports.fs,
      allowRoot: true,
    });

    const check = canMoveNode({
      sourcePath: cleanFrom,
      targetDirPath: cleanTargetDir,
    });
    if (!check.ok) {
      throw new CodingError({
        code: 'INVALID_OPERATION',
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
      actor,
    });
    return destPath;
  }

  async deleteNode(params: {
    readonly path: string;
    readonly actor?: CodingActor;
  }): Promise<{ readonly checkpointId?: string }> {
    const actor = params.actor ?? { kind: 'user' };
    assertActorAllowed(actor);
    const cleanPath = await assertSafePath({
      rawPath: params.path,
      fs: this.ports.fs,
    });

    const stat = await this.ports.fs.stat(cleanPath);
    let checkpointId: string | undefined;
    if (actor.kind === 'agent' && stat.kind === 'file') {
      const bytes = await this.ports.fs.readBytes(cleanPath);
      checkpointId = await this.ports.checkpoint.createBeforeMutation({
        path: cleanPath,
        beforeContent: new TextDecoder('utf-8').decode(bytes),
        actorId: actor.agentId,
      });
    }

    await this.ports.fs.trash(cleanPath);
    if (checkpointId) {
      await this.ports.checkpoint.recordAfterMutation({
        checkpointId,
        afterContent: null,
      });
    }

    this.ports.eventBus.emit({
      type: 'core.coding.fs.changed',
      workspaceId: this.getWorkspaceId(),
      changes: [{ path: cleanPath, kind: 'delete' }],
      timestamp: Date.now(),
    });
    log(`trashed ${cleanPath}`);
    return { checkpointId };
  }
}
