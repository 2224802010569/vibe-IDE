import { createHostedCodingPorts } from './api/adapters/hosted';
import { createStandaloneCodingPorts } from './api/adapters/standalone';
import type { CodingPorts } from './api/ports';
import { CodingUiStateStore } from './data/ui-state';
import { CODING_UI_DESCRIPTORS } from './ui/descriptors';
import { AgentOps } from './usecase/agent-ops';
import { BufferOps } from './usecase/buffer-ops';
import { FileOps } from './usecase/file-ops';
import { TreeOps } from './usecase/tree-ops';
import { WatchOps } from './usecase/watch-ops';

export * from './api/contract';
export * from './api/ports';
export * from './domain';
export {
  CODING_UI_DESCRIPTORS,
  createHostedCodingPorts,
  createStandaloneCodingPorts,
};

export interface CodingModule {
  readonly tree: TreeOps;
  readonly file: FileOps;
  readonly buffer: BufferOps;
  readonly watch: WatchOps;
  readonly agent: AgentOps;
  readonly uiDescriptors: typeof CODING_UI_DESCRIPTORS;
}

export function createCodingModule(params: {
  readonly ports: CodingPorts;
  readonly initialWorkspaceId?: string;
}): CodingModule {
  let activeWorkspaceId = params.initialWorkspaceId ?? 'default';
  const getWorkspaceId = (): string => activeWorkspaceId;
  const setWorkspaceId = (id: string): void => {
    activeWorkspaceId = id;
  };

  const uiState = new CodingUiStateStore(params.ports.state);
  const file = new FileOps({ ports: params.ports, getWorkspaceId });
  const tree = new TreeOps({ ports: params.ports, uiState, getWorkspaceId });
  const buffer = new BufferOps({ fileOps: file, uiState, getWorkspaceId });
  const watch = new WatchOps({
    ports: params.ports,
    bufferOps: buffer,
    setWorkspaceId,
  });
  const agent = new AgentOps({
    ports: params.ports,
    fileOps: file,
    treeOps: tree,
  });

  return {
    tree,
    file,
    buffer,
    watch,
    agent,
    uiDescriptors: CODING_UI_DESCRIPTORS,
  };
}
