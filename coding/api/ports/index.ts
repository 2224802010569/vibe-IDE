import type {
  CheckpointDiff,
  CodingActor,
  CodingLimits,
  CodingUiState,
  FsChangedEvent,
  FsChangedItem,
  TabInfo,
  TreeNodeKind,
} from '../../obj';

export interface FsStat {
  readonly kind: TreeNodeKind;
  readonly sizeBytes: number;
  readonly mtimeMs: number;
}

export interface FsDirEntry {
  readonly name: string;
  readonly kind: TreeNodeKind;
  readonly sizeBytes?: number;
  readonly mtimeMs?: number;
}

export interface FsPort {
  exists(relPath: string): Promise<boolean>;
  stat(relPath: string): Promise<FsStat>;
  readBytes(relPath: string): Promise<Uint8Array>;
  writeAtomic(params: {
    readonly relPath: string;
    readonly bytes: Uint8Array;
  }): Promise<void>;
  mkdir(relPath: string): Promise<void>;
  readdir(relPath: string): Promise<readonly FsDirEntry[]>;
  rename(params: {
    readonly fromPath: string;
    readonly toPath: string;
  }): Promise<void>;
  trash(relPath: string): Promise<void>;
  isInsideRoot(relPath: string): Promise<boolean>;
}

export interface WatchPort {
  watch(params: {
    readonly onBatch: (changes: readonly FsChangedItem[]) => void;
    readonly onError?: (error: Error) => void;
  }): () => void;
}

export interface CheckpointPort {
  createBeforeMutation(params: {
    readonly path: string;
    readonly beforeContent: string | null;
    readonly actorId: string;
  }): Promise<string>;
  recordAfterMutation(params: {
    readonly checkpointId: string;
    readonly afterContent: string | null;
  }): Promise<void>;
  getDiff(checkpointId: string): Promise<CheckpointDiff | undefined>;
  accept(checkpointId: string): Promise<void>;
  revert(checkpointId: string): Promise<CheckpointDiff>;
}

export interface CodingStatePort {
  get<T>(params: {
    readonly workspaceId: string;
    readonly key: string;
    readonly defaultValue: T;
  }): T;
  set(params: {
    readonly workspaceId: string;
    readonly key: string;
    readonly value: unknown;
  }): void;
  flush?(workspaceId: string): void;
  switchWorkspace?(workspaceId: string): void;
}

export interface UiStatePort {
  getExpanded(workspaceId: string): readonly string[];
  setExpanded(params: {
    readonly workspaceId: string;
    readonly expanded: readonly string[];
  }): void;
  getTabs(workspaceId: string): readonly TabInfo[];
  setTabs(params: {
    readonly workspaceId: string;
    readonly tabs: readonly TabInfo[];
  }): void;
  getLimits(workspaceId: string): Partial<CodingLimits>;
  getSnapshot(workspaceId: string): CodingUiState;
  flush(workspaceId: string): void;
  switchWorkspace(workspaceId: string): void;
}

export interface GatePort {
  assertActorAllowed(actor: CodingActor): void;
  assertSafePath(params: {
    readonly rawPath: string;
    readonly actor?: CodingActor;
    readonly allowRoot?: boolean;
  }): Promise<string>;
  assertFileSizeAllowed(params: {
    readonly sizeBytes: number;
    readonly actor: CodingActor;
    readonly limits?: Partial<CodingLimits>;
  }): void;
}

export interface StorageServiceLike {
  get<T = unknown>(params: {
    readonly scope:
      | { readonly kind: 'app' }
      | { readonly kind: 'workspace'; readonly workspaceId: string };
    readonly key: string;
    readonly defaultValue?: T;
  }): T | undefined;
  set(params: {
    readonly scope:
      | { readonly kind: 'app' }
      | { readonly kind: 'workspace'; readonly workspaceId: string };
    readonly key: string;
    readonly value: unknown;
  }): unknown;
  flushScope?(params: {
    readonly scope:
      | { readonly kind: 'app' }
      | { readonly kind: 'workspace'; readonly workspaceId: string };
  }): void;
  switchWorkspace?(params: { readonly workspaceId: string }): unknown;
}

export interface CodingEventBusPort {
  emit(event: FsChangedEvent): void;
}

export type CommandHandler = (payload: unknown) => Promise<unknown> | unknown;

export interface CommandRegistryPort {
  register(params: {
    readonly command: string;
    readonly handler: CommandHandler;
  }): () => void;
}

export interface CodingPorts {
  readonly fs: FsPort;
  readonly watch: WatchPort;
  readonly checkpoint: CheckpointPort;
  readonly state: CodingStatePort;
  readonly eventBus: CodingEventBusPort;
}
