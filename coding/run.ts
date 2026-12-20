import {
  createHostedCodingPorts,
  createNodeFsPort,
  createNodeWatchPort,
} from './api/adapters/hosted';
import { registerCodingCommands } from './api/adapters/hosted/commands';
import { createStandaloneCodingPorts } from './api/adapters/standalone';
import { createCodingGate } from './api/gate';
import type { CodingPorts, CommandRegistryPort } from './api/ports';
import { CodingUiStateStore } from './data/ui-state';
import { CODING_UI_DESCRIPTORS } from './ui/descriptors';
import { AgentOps } from './usecase/agent-ops';
import { BufferOps } from './usecase/buffer-ops';
import { FileOps } from './usecase/file-ops';
import { TreeOps } from './usecase/tree-ops';
import { WatchOps } from './usecase/watch-ops';

export {
  CODING_UI_DESCRIPTORS,
  createHostedCodingPorts,
  createNodeFsPort,
  createNodeWatchPort,
  createStandaloneCodingPorts,
  registerCodingCommands,
};

export interface CodingModule {
  readonly tree: TreeOps;
  readonly file: FileOps;
  readonly buffer: BufferOps;
  readonly watch: WatchOps;
  readonly agent: AgentOps;
  readonly uiDescriptors: typeof CODING_UI_DESCRIPTORS;
  dispose(): void;
}

export function startCodingModule(params: {
  readonly ports: CodingPorts;
  readonly workspaceId: string;
  readonly commandRegistry?: CommandRegistryPort;
}): CodingModule {
  let activeWorkspaceId = params.workspaceId;
  const getWorkspaceId = (): string => activeWorkspaceId;
  const setWorkspaceId = (id: string): void => {
    activeWorkspaceId = id;
  };

  const gate = createCodingGate({
    isInsideRoot: (relPath) => params.ports.fs.isInsideRoot(relPath),
  });
  const uiState = new CodingUiStateStore(params.ports.state);

  let watchRef: WatchOps | null = null;
  let bufferRef: BufferOps | null = null;

  const recordSelfMutation = (relPath: string): void => {
    watchRef?.recordSelfMutation(relPath);
  };

  const file = new FileOps({
    ports: params.ports,
    gate,
    uiState,
    getWorkspaceId,
    recordSelfMutation,
  });
  const tree = new TreeOps({
    ports: params.ports,
    gate,
    uiState,
    getWorkspaceId,
    hooks: {
      recordSelfMutation,
      onRenamed: (renameParams) => bufferRef?.remapRenamedPath(renameParams),
      onDeleted: (targetPath) => bufferRef?.removeDeletedPath(targetPath),
    },
  });
  const buffer = new BufferOps({ fileOps: file, uiState, getWorkspaceId });
  bufferRef = buffer;

  const watch = new WatchOps({
    ports: params.ports,
    bufferOps: buffer,
    uiState,
    getWorkspaceId,
    setWorkspaceId,
  });
  watchRef = watch;

  const agent = new AgentOps({
    ports: params.ports,
    fileOps: file,
    treeOps: tree,
  });

  const unregisterCommands = params.commandRegistry
    ? registerCodingCommands({
        registry: params.commandRegistry,
        targets: { tree, file, buffer, agent },
      })
    : undefined;

  return {
    tree,
    file,
    buffer,
    watch,
    agent,
    uiDescriptors: CODING_UI_DESCRIPTORS,
    dispose: () => {
      watch.stopWatching();
      unregisterCommands?.();
    },
  };
}
