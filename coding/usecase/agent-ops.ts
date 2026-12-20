import type {
  CheckpointDiff,
  FileReadResult,
  FileWriteResult,
} from '../api/contract';
import type { CodingPorts } from '../api/ports';
import type { TreeNode, TreeNodeKind } from '../domain';
import type { FileOps } from './file-ops';
import type { TreeOps } from './tree-ops';

export class AgentOps {
  private readonly ports: CodingPorts;
  private readonly fileOps: FileOps;
  private readonly treeOps: TreeOps;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly fileOps: FileOps;
    readonly treeOps: TreeOps;
  }) {
    this.ports = params.ports;
    this.fileOps = params.fileOps;
    this.treeOps = params.treeOps;
  }

  readFile(params: {
    readonly agentId: string;
    readonly path: string;
  }): Promise<FileReadResult> {
    return this.fileOps.readFile({
      path: params.path,
      actor: { kind: 'agent', agentId: params.agentId },
    });
  }

  listTree(params: {
    readonly agentId: string;
    readonly dirPath?: string;
  }): Promise<readonly TreeNode[]> {
    return this.treeOps.listChildren({
      dirPath: params.dirPath,
      actor: { kind: 'agent', agentId: params.agentId },
    });
  }

  writeFile(params: {
    readonly agentId: string;
    readonly path: string;
    readonly content: string;
    readonly expectedVersion?: string;
  }): Promise<FileWriteResult & { readonly checkpointId?: string }> {
    return this.fileOps.writeFile({
      path: params.path,
      content: params.content,
      expectedVersion: params.expectedVersion,
      actor: { kind: 'agent', agentId: params.agentId },
    });
  }

  createNode(params: {
    readonly agentId: string;
    readonly path: string;
    readonly kind: TreeNodeKind;
  }): Promise<string> {
    return this.treeOps.createNode({
      path: params.path,
      kind: params.kind,
      actor: { kind: 'agent', agentId: params.agentId },
    });
  }

  deleteNode(params: {
    readonly agentId: string;
    readonly path: string;
  }): Promise<{ readonly checkpointId?: string }> {
    return this.treeOps.deleteNode({
      path: params.path,
      actor: { kind: 'agent', agentId: params.agentId },
    });
  }

  getCheckpointDiff(checkpointId: string): Promise<CheckpointDiff | undefined> {
    return this.ports.checkpoint.getDiff(checkpointId);
  }

  acceptCheckpoint(checkpointId: string): Promise<void> {
    return this.ports.checkpoint.accept(checkpointId);
  }

  revertCheckpoint(checkpointId: string): Promise<CheckpointDiff> {
    return this.ports.checkpoint.revert(checkpointId);
  }
}
