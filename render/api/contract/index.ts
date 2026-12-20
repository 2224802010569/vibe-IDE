import type { ComponentSchema, UiDescriptor } from '../../domain';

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
    this.code = params.code;
  }
}

export type Scope =
  | { readonly kind: 'app' }
  | { readonly kind: 'workspace'; readonly workspaceId: string };

export interface Entry {
  readonly key: string;
  readonly value: unknown;
  readonly updatedAt: number;
}

export type BatchOperation =
  | { readonly type: 'set'; readonly key: string; readonly value: unknown }
  | { readonly type: 'delete'; readonly key: string };

export type RegistryKind = 'component' | 'slot' | 'command' | 'event';

export interface RegistryItem {
  readonly kind: RegistryKind;
  readonly name: string;
  readonly owner: string;
  readonly schema?: ComponentSchema | Record<string, unknown>;
}

export interface StorageChangedEvent {
  readonly type: 'storage.changed';
  readonly scope: Scope;
  readonly keys: readonly string[];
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

export interface SlotRequestCommandPayload {
  readonly owner: string;
  readonly slotId: string;
  readonly descriptor: UiDescriptor;
}

export interface SlotReleaseCommandPayload {
  readonly owner: string;
  readonly slotId: string;
}

export interface ViewSelectCommandPayload {
  readonly slotId: string;
  readonly itemId: string;
}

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
