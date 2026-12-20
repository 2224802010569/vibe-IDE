import type {
  HostedModuleContext,
  HostedModuleHandle,
  Scope,
} from '../../../../../shared/contract';
import { createLogger } from '../../../../../shared/log';
import { createNodeModuleDiscovery } from '../api/adapters/node-discovery';
import type { ModuleLoaderService } from '../api/contract';
import type {
  LoaderEventBusPort,
  LoaderGatePort,
  LoaderProcessPort,
  LoaderRegistryPort,
  LoaderStoragePort,
  ModuleDiscoveryPort,
} from '../api/ports';
import { resolveModuleDependencies } from '../domain';
import type {
  DiscoveredModule,
  LoadedModuleRecord,
  RejectedModule,
} from '../obj/entity';
import { ModuleLoaderError } from '../obj/error';

const log = createLogger({
  task: 'loader',
  module: 'module-loader',
  file: 'usecase',
});

export interface ModuleLoaderOptions {
  readonly discovery?: ModuleDiscoveryPort;
  readonly storage: LoaderStoragePort;
  readonly eventBus: LoaderEventBusPort;
  readonly registry: LoaderRegistryPort;
  readonly gate: LoaderGatePort;
  readonly processHost?: LoaderProcessPort;
  readonly getWorkspaceId: () => string;
  readonly getWorkspaceRoot: () => string;
  readonly trashItem?: (absPath: string) => Promise<void>;
  readonly kernelProvides?: readonly string[];
}

export function createModuleLoaderService(
  options: ModuleLoaderOptions,
): ModuleLoaderService {
  const discovery = options.discovery ?? createNodeModuleDiscovery();
  const loaded = new Map<string, LoadedModuleRecord>();
  const services = new Map<string, unknown>();

  const registerUiDescriptors = (params: {
    readonly owner: string;
    readonly handle: HostedModuleHandle;
  }): void => {
    const descriptors = params.handle.uiDescriptors;
    if (!descriptors || descriptors.length === 0) {
      return;
    }
    for (const desc of descriptors) {
      const id = typeof desc.id === 'string' ? desc.id : undefined;
      if (!id) {
        continue;
      }
      options.registry.register({
        kind: 'slot',
        name: id,
        owner: params.owner,
        schema: desc,
      });
    }
  };

  const buildModuleContext = (mod: DiscoveredModule): HostedModuleContext => ({
    manifest: mod.manifest,
    getWorkspaceId: options.getWorkspaceId,
    getWorkspaceRoot: options.getWorkspaceRoot,
    storage: options.storage,
    eventBus: {
      publish: (event) =>
        options.eventBus.publish({ owner: mod.manifest.id, event }),
      subscribe: (params) => options.eventBus.subscribe(params),
    },
    commandRegistry: {
      register: ({ command, handler }) =>
        options.registry.register({
          kind: 'command',
          name: command,
          owner: mod.manifest.id,
          handler,
        }),
      invoke: ({ name, args }) =>
        options.registry.invoke({ owner: mod.manifest.id, name, args }),
    },
    getService: <T = unknown>(provideId: string) =>
      services.get(provideId) as T | undefined,
    trashItem: options.trashItem,
  });

  const startSingle = async (
    mod: DiscoveredModule,
  ): Promise<LoadedModuleRecord> => {
    if (loaded.has(mod.manifest.id)) {
      throw new ModuleLoaderError({
        code: 'SLOT_CONFLICT',
        message: `Module "${mod.manifest.id}" is already loaded`,
      });
    }

    options.gate.registerOwner({
      owner: mod.manifest.id,
      permissions: mod.manifest.permissions ?? [],
    });

    let handle: HostedModuleHandle | undefined;
    if (mod.manifest.runtime === 'main') {
      const entry = await discovery.loadEntry({
        dirPath: mod.dirPath,
        manifest: mod.manifest,
      });
      if (!entry) {
        options.gate.unregisterOwner(mod.manifest.id);
        throw new ModuleLoaderError({
          code: 'NOT_FOUND',
          message: `Missing hosted entry for module "${mod.manifest.id}"`,
        });
      }
      handle = await entry(buildModuleContext(mod));
      if (handle.services) {
        for (const [cap, svc] of Object.entries(handle.services)) {
          services.set(cap, svc);
        }
      }
      registerUiDescriptors({ owner: mod.manifest.id, handle });
    } else if (mod.manifest.runtime === 'process' && mod.manifest.entry) {
      if (!options.processHost) {
        options.gate.unregisterOwner(mod.manifest.id);
        throw new ModuleLoaderError({
          code: 'UNSUPPORTED_CAPABILITY',
          message: `No processHost available for "${mod.manifest.id}"`,
        });
      }
      await options.processHost.spawn({
        owner: mod.manifest.id,
        kind: mod.manifest.entry.endsWith('.py') ? 'python' : 'worker',
        command: mod.manifest.entry.endsWith('.py') ? 'python' : 'node',
        args: [mod.manifest.entry],
        cwd: mod.dirPath,
      });
    }

    const record: LoadedModuleRecord = {
      manifest: mod.manifest,
      dirPath: mod.dirPath,
      handle,
    };
    loaded.set(mod.manifest.id, record);
    log('started module', {
      id: mod.manifest.id,
      runtime: mod.manifest.runtime,
    });
    return record;
  };

  const stopSingle = async (moduleId: string): Promise<boolean> => {
    const record = loaded.get(moduleId);
    if (!record) {
      return false;
    }

    await record.handle?.dispose();
    if (record.handle?.services) {
      for (const cap of Object.keys(record.handle.services)) {
        services.delete(cap);
      }
    }

    options.registry.unregisterByOwner(moduleId);
    options.gate.unregisterOwner(moduleId);
    await options.processHost?.stopByOwner(moduleId);

    const scopes: readonly Scope[] = [
      { kind: 'app' },
      { kind: 'workspace', workspaceId: options.getWorkspaceId() },
    ];
    for (const scope of scopes) {
      options.storage.purgeNamespace?.({ scope, namespace: moduleId });
    }

    loaded.delete(moduleId);
    log('stopped module', { id: moduleId });
    return true;
  };

  return {
    discover: (roots) => discovery.discover(roots),

    resolve: (discovered) =>
      resolveModuleDependencies({
        discovered,
        kernelProvides: options.kernelProvides,
      }),

    async bootAll(roots) {
      const discovered = discovery.discover(roots);
      const resolved = resolveModuleDependencies({
        discovered,
        kernelProvides: options.kernelProvides,
      });

      const rejected: RejectedModule[] = [...resolved.rejected];
      for (const rej of resolved.rejected) {
        options.eventBus.emitRejected({
          type: 'contribution.rejected',
          owner: rej.id,
          name: rej.id,
          code: rej.code,
          reason: rej.reason,
          timestamp: Date.now(),
        });
      }

      const started: LoadedModuleRecord[] = [];
      for (const mod of resolved.ordered) {
        try {
          started.push(await startSingle(mod));
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          rejected.push({
            id: mod.manifest.id,
            dirPath: mod.dirPath,
            code: 'UNSUPPORTED_CAPABILITY',
            reason,
          });
          options.eventBus.emitRejected({
            type: 'contribution.rejected',
            owner: mod.manifest.id,
            name: mod.manifest.id,
            code: 'UNSUPPORTED_CAPABILITY',
            reason,
            timestamp: Date.now(),
          });
        }
      }

      return { started, rejected };
    },

    startModule: startSingle,
    stopModule: stopSingle,

    async stopAll() {
      const ids = Array.from(loaded.keys()).reverse();
      for (const id of ids) {
        await stopSingle(id);
      }
    },

    listLoaded: () => Array.from(loaded.values()),

    getService: <T = unknown>(provideId: string) =>
      services.get(provideId) as T | undefined,
  };
}
