import type {
  BatchOperation,
  Entry,
  RegistryItem,
  RegistryKind,
  RendererEvent,
  Scope,
} from '../contract';

export interface StatePort {
  get(params: {
    readonly scope: Scope;
    readonly key: string;
    readonly defaultValue?: unknown;
  }): Promise<unknown>;
  set(params: {
    readonly scope: Scope;
    readonly key: string;
    readonly value: unknown;
  }): Promise<Entry>;
  delete(params: {
    readonly scope: Scope;
    readonly key: string;
  }): Promise<boolean>;
  list(params: {
    readonly scope: Scope;
    readonly prefix?: string;
  }): Promise<readonly Entry[]>;
  batch(params: {
    readonly scope: Scope;
    readonly operations: readonly BatchOperation[];
  }): Promise<void>;
  snapshot(params: {
    readonly scope: Scope;
    readonly prefixes: readonly string[];
  }): Promise<readonly Entry[]>;
  activeScope(): Promise<readonly Scope[]>;
}

export interface CommandPort {
  invoke<T = unknown>(params: {
    readonly name: string;
    readonly args?: Record<string, unknown>;
  }): Promise<T>;
}

export interface EventFilter {
  readonly scope?: Scope;
  readonly prefix?: string;
  readonly owner?: string;
}

export interface EventPort {
  subscribe<T extends RendererEvent = RendererEvent>(params: {
    readonly type: T['type'];
    readonly filter?: EventFilter;
    readonly handler: (event: T) => void;
  }): () => void;
}

export interface RegistryPort {
  snapshot(params?: {
    readonly kinds?: readonly RegistryKind[];
  }): Promise<readonly RegistryItem[]>;
}

export interface RendererPorts {
  readonly state: StatePort;
  readonly command: CommandPort;
  readonly event: EventPort;
  readonly registry: RegistryPort;
}
