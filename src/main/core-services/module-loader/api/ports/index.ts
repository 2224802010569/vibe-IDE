import type {
  ContributionRejectedEvent,
  HostedModuleEntry,
  ModuleManifest,
  RegistryItem,
  Scope,
  StorageServiceLike,
} from '../../../../../../shared/contract';
import type { DiscoveredModule } from '../../obj/entity';

export interface ModuleDiscoveryPort {
  discover(roots: readonly string[]): readonly DiscoveredModule[];
  loadEntry(params: {
    readonly dirPath: string;
    readonly manifest: ModuleManifest;
  }): Promise<HostedModuleEntry | undefined>;
}

export interface LoaderStoragePort extends StorageServiceLike {
  purgeNamespace?(params: {
    readonly scope: Scope;
    readonly namespace: string;
  }): readonly string[];
}

export interface LoaderEventBusPort {
  publish(params: {
    readonly owner: string;
    readonly event: { readonly type: string; readonly [key: string]: unknown };
  }): void;
  subscribe(params: {
    readonly type: string;
    readonly handler: (event: unknown) => void;
  }): () => void;
  emitRejected(event: ContributionRejectedEvent): void;
}

export interface LoaderRegistryPort {
  register(params: {
    readonly kind: RegistryItem['kind'];
    readonly name: string;
    readonly owner: string;
    readonly schema?: Record<string, unknown>;
    readonly handler?: (payload: unknown) => Promise<unknown> | unknown;
  }): () => void;
  unregisterByOwner(owner: string): readonly string[];
  invoke<T = unknown>(params: {
    readonly owner?: string;
    readonly name: string;
    readonly args?: unknown;
  }): Promise<T>;
}

export interface LoaderGatePort {
  registerOwner(params: {
    readonly owner: string;
    readonly permissions: readonly string[];
  }): void;
  unregisterOwner(owner: string): void;
}

export interface LoaderProcessPort {
  spawn(params: {
    readonly owner: string;
    readonly kind: 'worker' | 'python';
    readonly command: string;
    readonly args?: readonly string[];
    readonly cwd?: string;
  }): Promise<unknown>;
  stopByOwner(owner: string): Promise<number>;
}
