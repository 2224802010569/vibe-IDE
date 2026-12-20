import { createLogger } from '../../shared/log';
import { assertNodeSqliteSupported, startFlushTicker } from './app/lifecycle';
import { shutdownKernel } from './app/shutdown';
import {
  createWorkspaceController,
  type WorkspaceController,
} from './app/workspace';
import {
  createCommandRegistryService,
  type CommandRegistryService,
} from './core-services/command-registry';
import {
  EVENT_BUS_CONSTS,
  createEventBusService,
  type EventBusService,
} from './core-services/event-bus';
import {
  createIpcBridgeService,
  type IpcBridgeService,
} from './core-services/ipc-bridge';
import {
  createModuleLoaderService,
  type ModuleDiscoveryPort,
  type ModuleLoaderService,
} from './core-services/module-loader';
import {
  createPermissionGateService,
  type PermissionGateService,
} from './core-services/permission-gate';
import {
  createProcessHostService,
  type ProcessHostService,
} from './core-services/process-host';
import {
  createStorageService,
  type StorageService,
} from './core-services/storage';

const log = createLogger({
  task: 'boot',
  module: 'main',
  file: 'kernel',
});

export interface KernelInstance {
  readonly storage: StorageService;
  readonly eventBus: EventBusService;
  readonly permissionGate: PermissionGateService;
  readonly commandRegistry: CommandRegistryService;
  readonly processHost: ProcessHostService;
  readonly moduleLoader: ModuleLoaderService;
  readonly ipcBridge: IpcBridgeService;
  readonly workspace: WorkspaceController;
  boot(moduleRoots: readonly string[]): Promise<void>;
  shutdown(): Promise<void>;
}

export function createKernel(options: {
  readonly storageDir: string;
  readonly initialWorkspaceId: string;
  readonly initialWorkspaceRoot: string;
  readonly trashItem?: (absPath: string) => Promise<void>;
  readonly discovery?: ModuleDiscoveryPort;
  readonly flushIntervalMs?: number;
}): KernelInstance {
  assertNodeSqliteSupported();

  let eventBusRef: EventBusService | null = null;

  const storage = createStorageService({
    baseDir: options.storageDir,
    onChanged: (event) => {
      eventBusRef?.bridgeStorage(event);
    },
  });

  const permissionGate = createPermissionGateService({
    rejectionSink: {
      emitRejected: (event) => {
        eventBusRef?.publish({
          owner: EVENT_BUS_CONSTS.KERNEL_OWNER,
          event: { ...event },
        });
      },
    },
  });

  const eventBus = createEventBusService({
    permission: {
      canPublish: ({ owner, eventType }) =>
        permissionGate.check({
          owner,
          action: 'event.publish',
          target: eventType,
        }),
    },
  });
  eventBusRef = eventBus;

  const commandRegistry = createCommandRegistryService({
    eventSink: {
      emitChanged: (event) => {
        eventBus.publish({
          owner: EVENT_BUS_CONSTS.KERNEL_OWNER,
          event: { ...event },
        });
      },
    },
    gate: {
      assertInvokeAllowed: ({ owner, command }) => {
        permissionGate.assert({
          owner,
          action: 'command.invoke',
          target: command,
        });
      },
    },
  });

  const processHost = createProcessHostService({
    gate: {
      assertSpawnAllowed: ({ owner, command }) => {
        permissionGate.assert({
          owner,
          action: 'process.spawn',
          target: command,
        });
      },
    },
  });

  const workspace = createWorkspaceController({
    initialWorkspaceId: options.initialWorkspaceId,
    initialWorkspaceRoot: options.initialWorkspaceRoot,
    storage,
    eventBus,
    commandRegistry,
  });

  const moduleLoader = createModuleLoaderService({
    discovery: options.discovery,
    storage,
    eventBus: {
      publish: (params) => eventBus.publish(params),
      subscribe: (params) => eventBus.subscribe(params),
      emitRejected: (event) => {
        eventBus.publish({
          owner: EVENT_BUS_CONSTS.KERNEL_OWNER,
          event: { ...event },
        });
      },
    },
    registry: commandRegistry,
    gate: permissionGate,
    processHost,
    getWorkspaceId: () => workspace.getWorkspaceId(),
    getWorkspaceRoot: () => workspace.getWorkspaceRoot(),
    trashItem: options.trashItem,
  });

  const ipcBridge = createIpcBridgeService({
    storage,
    registry: commandRegistry,
    eventBus,
    scope: workspace,
  });

  storage.openScope({ scope: { kind: 'app' } });
  storage.openScope({
    scope: { kind: 'workspace', workspaceId: options.initialWorkspaceId },
  });

  const stopFlushTicker = startFlushTicker({
    storage,
    intervalMs: options.flushIntervalMs,
  });

  log('kernel services initialized', [
    'storage',
    'permission-gate',
    'event-bus',
    'command-registry',
    'process-host',
    'module-loader',
    'ipc-bridge',
  ]);

  return {
    storage,
    eventBus,
    permissionGate,
    commandRegistry,
    processHost,
    moduleLoader,
    ipcBridge,
    workspace,

    async boot(moduleRoots) {
      const { started, rejected } = await moduleLoader.bootAll(moduleRoots);
      log('modules booted', {
        started: started.map((m) => m.manifest.id),
        rejected: rejected.map((r) => ({ id: r.id, reason: r.reason })),
      });
    },

    async shutdown() {
      await shutdownKernel({
        stopFlushTicker,
        moduleLoader,
        processHost,
        ipcBridge,
        storage,
      });
    },
  };
}
