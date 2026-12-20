import { COMMANDS } from '../../../obj';
import type { AgentOps } from '../../../usecase/agent-ops';
import type { BufferOps } from '../../../usecase/buffer-ops';
import type { FileOps } from '../../../usecase/file-ops';
import type { TreeOps } from '../../../usecase/tree-ops';
import { assertCommandPayloadValid } from '../../gate';
import type { CommandHandler, CommandRegistryPort } from '../../ports';

export interface CodingCommandTargets {
  readonly tree: TreeOps;
  readonly file: FileOps;
  readonly buffer: BufferOps;
  readonly agent: AgentOps;
}

function buildCommandMap(
  targets: CodingCommandTargets,
): Readonly<Record<string, CommandHandler>> {
  return {
    [COMMANDS.TREE_LIST]: (p) =>
      targets.tree.listChildren(p as Parameters<TreeOps['listChildren']>[0]),
    [COMMANDS.TREE_TOGGLE_EXPAND]: (p) =>
      targets.tree.toggleExpand(p as Parameters<TreeOps['toggleExpand']>[0]),
    [COMMANDS.TREE_CREATE]: (p) =>
      targets.tree.createNode(p as Parameters<TreeOps['createNode']>[0]),
    [COMMANDS.TREE_RENAME]: (p) =>
      targets.tree.renameNode(p as Parameters<TreeOps['renameNode']>[0]),
    [COMMANDS.TREE_MOVE]: (p) =>
      targets.tree.moveNode(p as Parameters<TreeOps['moveNode']>[0]),
    [COMMANDS.TREE_DELETE]: (p) =>
      targets.tree.deleteNode(p as Parameters<TreeOps['deleteNode']>[0]),
    [COMMANDS.FILE_READ]: (p) =>
      targets.file.readFile(p as Parameters<FileOps['readFile']>[0]),
    [COMMANDS.FILE_WRITE]: (p) =>
      targets.file.writeFile(p as Parameters<FileOps['writeFile']>[0]),
    [COMMANDS.BUFFER_OPEN_TAB]: (p) =>
      targets.buffer.openTab(p as Parameters<BufferOps['openTab']>[0]),
    [COMMANDS.BUFFER_EDIT]: (p) =>
      targets.buffer.editBuffer(p as Parameters<BufferOps['editBuffer']>[0]),
    [COMMANDS.BUFFER_SAVE]: (p) =>
      targets.buffer.saveBuffer(p as Parameters<BufferOps['saveBuffer']>[0]),
    [COMMANDS.BUFFER_CLOSE_TAB]: (p) =>
      targets.buffer.closeTab(p as Parameters<BufferOps['closeTab']>[0]),
    [COMMANDS.AGENT_READ_FILE]: (p) =>
      targets.agent.readFile(p as Parameters<AgentOps['readFile']>[0]),
    [COMMANDS.AGENT_LIST_TREE]: (p) =>
      targets.agent.listTree(p as Parameters<AgentOps['listTree']>[0]),
    [COMMANDS.AGENT_WRITE_FILE]: (p) =>
      targets.agent.writeFile(p as Parameters<AgentOps['writeFile']>[0]),
    [COMMANDS.AGENT_CREATE_NODE]: (p) =>
      targets.agent.createNode(p as Parameters<AgentOps['createNode']>[0]),
    [COMMANDS.AGENT_DELETE_NODE]: (p) =>
      targets.agent.deleteNode(p as Parameters<AgentOps['deleteNode']>[0]),
    [COMMANDS.CHECKPOINT_DIFF]: (p) =>
      targets.agent.getCheckpointDiff(
        (p as { checkpointId: string }).checkpointId,
      ),
    [COMMANDS.CHECKPOINT_ACCEPT]: (p) =>
      targets.agent.acceptCheckpoint(
        (p as { checkpointId: string }).checkpointId,
      ),
    [COMMANDS.CHECKPOINT_REVERT]: (p) =>
      targets.agent.revertCheckpoint(
        (p as { checkpointId: string }).checkpointId,
      ),
  };
}

export function registerCodingCommands(params: {
  readonly registry: CommandRegistryPort;
  readonly targets: CodingCommandTargets;
}): () => void {
  const commandMap = buildCommandMap(params.targets);
  const unsubs: Array<() => void> = [];

  for (const [command, handler] of Object.entries(commandMap)) {
    const unsub = params.registry.register({
      command,
      handler: (payload) => {
        assertCommandPayloadValid({ command, payload });
        return handler(payload);
      },
    });
    unsubs.push(unsub);
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
