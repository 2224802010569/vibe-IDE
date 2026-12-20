import type {
  BatchOperation,
  Entry,
  RegistryItem,
  RegistryKind,
  Scope,
} from '../../../../../../shared/contract';

export interface BridgeStoragePort {
  list(params: {
    readonly scope: Scope;
    readonly prefix?: string;
  }): readonly Entry[];
  batch(params: {
    readonly scope: Scope;
    readonly operations: readonly BatchOperation[];
  }): void;
}

export interface BridgeRegistryPort {
  snapshot(params?: { readonly kind?: RegistryKind }): readonly RegistryItem[];
  invoke<T = unknown>(params: {
    readonly owner?: string;
    readonly name: string;
    readonly args?: unknown;
  }): Promise<T>;
}

export interface BridgeEventBusPort {
  subscribe(params: {
    readonly type: string;
    readonly filter?: Record<string, unknown>;
    readonly handler: (event: unknown) => void;
  }): () => void;
}

export interface BridgeScopePort {
  getActiveScopes(): readonly Scope[];
}
