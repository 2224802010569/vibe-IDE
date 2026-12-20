import type { Scope } from '../../../shared/contract';
import { createLogger } from '../../../shared/log';
import type { CommandRegistryService } from '../core-services/command-registry';
import {
  EVENT_BUS_CONSTS,
  type EventBusService,
} from '../core-services/event-bus';
import type { StorageService } from '../core-services/storage';

const log = createLogger({
  task: 'workspace',
  module: 'app',
  file: 'workspace',
});

export interface WorkspaceController {
  getWorkspaceId(): string;
  getWorkspaceRoot(): string;
  getActiveScopes(): readonly Scope[];
  switchWorkspace(params: {
    readonly workspaceId: string;
    readonly workspaceRoot: string;
  }): Promise<void>;
}

export function createWorkspaceController(params: {
  readonly initialWorkspaceId: string;
  readonly initialWorkspaceRoot: string;
  readonly storage: StorageService;
  readonly eventBus: EventBusService;
  readonly commandRegistry: CommandRegistryService;
}): WorkspaceController {
  let activeId = params.initialWorkspaceId;
  let activeRoot = params.initialWorkspaceRoot;

  return {
    getWorkspaceId: () => activeId,
    getWorkspaceRoot: () => activeRoot,
    getActiveScopes: () => [
      { kind: 'app' },
      { kind: 'workspace', workspaceId: activeId },
    ],

    async switchWorkspace({ workspaceId, workspaceRoot }) {
      const prevScope: Scope = { kind: 'workspace', workspaceId: activeId };
      const nextScope: Scope = { kind: 'workspace', workspaceId };
      activeId = workspaceId;
      activeRoot = workspaceRoot;

      params.storage.switchWorkspace({ workspaceId });
      params.eventBus.publish({
        owner: EVENT_BUS_CONSTS.KERNEL_OWNER,
        event: {
          type: 'scope.changed',
          opened: [{ kind: 'app' }, nextScope],
          closed: prevScope.workspaceId === workspaceId ? [] : [prevScope],
          timestamp: Date.now(),
        },
      });

      const hasSwitchCmd = params.commandRegistry
        .snapshot({ kind: 'command' })
        .some((item) => item.name === 'coding.watch.switchWorkspace');

      if (hasSwitchCmd) {
        await params.commandRegistry.invoke({
          owner: EVENT_BUS_CONSTS.KERNEL_OWNER,
          name: 'coding.watch.switchWorkspace',
          args: { workspaceId, workspaceRoot },
        });
      }

      log('switched workspace', { workspaceId, workspaceRoot });
    },
  };
}
