import type { TreeNodeKind } from '../../domain';
import type {
  CheckpointDiff,
  FsChangedEvent,
  FsChangedItem,
} from '../contract';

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
}

export interface CodingEventBusPort {
  emit(event: FsChangedEvent): void;
}

export interface CodingPorts {
  readonly fs: FsPort;
  readonly watch: WatchPort;
  readonly checkpoint: CheckpointPort;
  readonly state: CodingStatePort;
  readonly eventBus: CodingEventBusPort;
}
