export type Scope =
  | { readonly kind: 'app' }
  | { readonly kind: 'workspace'; readonly workspaceId: string };

export type Key = string;

export type Namespace = string;

export type StorageValue = unknown;

export interface Entry {
  readonly key: Key;
  readonly value: StorageValue;
  readonly updatedAt: number;
}

export type BatchOperation =
  | { readonly type: 'set'; readonly key: Key; readonly value: StorageValue }
  | { readonly type: 'delete'; readonly key: Key };

export type RendererErrorCode =
  | 'INVALID_KEY'
  | 'INVALID_NAMESPACE'
  | 'SCOPE_NOT_OPEN'
  | 'PERMISSION_DENIED'
  | 'INVALID_SCHEMA'
  | 'SLOT_CONFLICT'
  | 'UNSUPPORTED_CAPABILITY'
  | 'NOT_FOUND';

export class RendererError extends Error {
  readonly code: RendererErrorCode;

  constructor(params: {
    readonly code: RendererErrorCode;
    readonly message: string;
  }) {
    super(params.message);
    this.name = 'RendererError';
    this.code = params.code;
  }
}

export type RegistryKind = 'component' | 'slot' | 'command' | 'event';

export interface RegistryItem {
  readonly kind: RegistryKind;
  readonly name: string;
  readonly owner: string;
  readonly schema?: Record<string, unknown>;
}

export interface StorageChangedEvent {
  readonly type: 'storage.changed';
  readonly scope: Scope;
  readonly keys: readonly Key[];
  readonly reason: 'set' | 'delete' | 'batch' | 'purge' | 'restore';
  readonly timestamp: number;
}

export interface ScopeChangedEvent {
  readonly type: 'scope.changed';
  readonly opened: readonly Scope[];
  readonly closed: readonly Scope[];
  readonly timestamp: number;
}

export interface RegistryChangedEvent {
  readonly type: 'registry.changed';
  readonly kind: RegistryKind;
  readonly action: 'added' | 'updated' | 'removed';
  readonly names: readonly string[];
  readonly owner: string;
  readonly timestamp: number;
}

export interface ContributionRejectedEvent {
  readonly type: 'contribution.rejected';
  readonly owner: string;
  readonly name: string;
  readonly code: RendererErrorCode;
  readonly reason: string;
  readonly timestamp: number;
}

export interface UiNotifyEvent {
  readonly type: 'ui.notify';
  readonly level: 'info' | 'warn' | 'error';
  readonly message: string;
  readonly owner?: string;
  readonly timestamp: number;
}

export type RendererEvent =
  | StorageChangedEvent
  | ScopeChangedEvent
  | RegistryChangedEvent
  | ContributionRejectedEvent
  | UiNotifyEvent;

export type BridgeChannel =
  | 'storage.snapshot'
  | 'storage.list'
  | 'storage.batch'
  | 'scope.active'
  | 'registry.snapshot'
  | 'command.invoke'
  | 'event.subscribe'
  | 'event.unsubscribe'
  | 'event.push';

export interface BridgeRequestEnvelope<T = unknown> {
  readonly channel: BridgeChannel;
  readonly requestId: string;
  readonly payload: T;
}

export interface BridgeResponseEnvelope<T = unknown> {
  readonly requestId: string;
  readonly ok: boolean;
  readonly result?: T;
  readonly error?: {
    readonly code: RendererErrorCode;
    readonly message: string;
  };
}

export interface VibePreloadBridge {
  invoke<TReq = unknown, TRes = unknown>(
    envelope: BridgeRequestEnvelope<TReq>,
  ): Promise<BridgeResponseEnvelope<TRes>>;
  onEvent(listener: (event: RendererEvent) => void): () => void;
}

export interface StorageServiceLike {
  get<T = StorageValue>(params: {
    readonly scope: Scope;
    readonly key: Key;
    readonly defaultValue?: T;
  }): T | undefined;
  set(params: {
    readonly scope: Scope;
    readonly key: Key;
    readonly value: StorageValue;
  }): Entry;
  delete?(params: { readonly scope: Scope; readonly key: Key }): boolean;
  list?(params: {
    readonly scope: Scope;
    readonly prefix?: string;
  }): readonly Entry[];
  batch?(params: {
    readonly scope: Scope;
    readonly operations: readonly BatchOperation[];
  }): void;
  flushScope?(params: { readonly scope: Scope }): void;
  switchWorkspace?(params: { readonly workspaceId: string }): unknown;
}

export type ModuleRuntime = 'main' | 'renderer' | 'process';

export interface ModuleManifest {
  readonly id: string;
  readonly version: string;
  readonly apiVersion: number;
  readonly runtime: ModuleRuntime;
  readonly provides: readonly string[];
  readonly requires: readonly string[];
  readonly optional?: readonly string[];
  readonly permissions?: readonly string[];
  readonly entry?: string;
}

export interface HostedEventBusPort {
  publish(event: {
    readonly type: string;
    readonly [key: string]: unknown;
  }): void;
  subscribe(params: {
    readonly type: string;
    readonly handler: (event: unknown) => void;
  }): () => void;
}

export interface HostedCommandRegistryPort {
  register(params: {
    readonly command: string;
    readonly handler: (payload: unknown) => Promise<unknown> | unknown;
  }): () => void;
  invoke<T = unknown>(params: {
    readonly name: string;
    readonly args?: unknown;
  }): Promise<T>;
}

export interface HostedModuleContext {
  readonly manifest: ModuleManifest;
  readonly getWorkspaceId: () => string;
  readonly getWorkspaceRoot: () => string;
  readonly storage: StorageServiceLike;
  readonly eventBus: HostedEventBusPort;
  readonly commandRegistry: HostedCommandRegistryPort;
  getService<T = unknown>(provideId: string): T | undefined;
  readonly trashItem?: (absPath: string) => Promise<void>;
}

export interface HostedModuleHandle {
  dispose(): Promise<void> | void;
  readonly uiDescriptors?: readonly Record<string, unknown>[];
  readonly services?: Readonly<Record<string, unknown>>;
}

export type HostedModuleEntry = (
  context: HostedModuleContext,
) => Promise<HostedModuleHandle> | HostedModuleHandle;
