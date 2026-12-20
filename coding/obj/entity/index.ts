import type { EVENTS } from '../const';

export type TreeNodeKind = 'dir' | 'file';

export interface TreeNode {
  readonly path: string;
  readonly name: string;
  readonly kind: TreeNodeKind;
  readonly sizeBytes?: number;
  readonly mtimeMs?: number;
}

export type EolStyle = '\n' | '\r\n';

export interface BufferState {
  readonly path: string;
  readonly content: string;
  readonly savedVersion: string;
  readonly eol: EolStyle;
  readonly language: string;
  readonly dirty: boolean;
  readonly conflict: boolean;
}

export type CodingActor =
  | { readonly kind: 'user' }
  | { readonly kind: 'agent'; readonly agentId: string };

export interface CodingLimits {
  readonly maxUserFileBytes: number;
  readonly maxAgentFileBytes: number;
}

export interface FileReadResult {
  readonly path: string;
  readonly content: string;
  readonly version: string;
  readonly eol: EolStyle;
  readonly language: string;
  readonly sizeBytes: number;
}

export interface FileWriteResult {
  readonly path: string;
  readonly version: string;
  readonly sizeBytes: number;
  readonly checkpointId?: string;
}

export type FsChangeKind = 'create' | 'update' | 'delete';

export interface FsChangedItem {
  readonly path: string;
  readonly kind: FsChangeKind;
}

export interface FsChangedEvent {
  readonly type: typeof EVENTS.FS_CHANGED;
  readonly workspaceId: string;
  readonly changes: readonly FsChangedItem[];
  readonly timestamp: number;
}

export interface TabInfo {
  readonly path: string;
  readonly active: boolean;
}

export interface CodingUiState {
  readonly expanded: readonly string[];
  readonly tabs: readonly TabInfo[];
}

export interface CheckpointDiff {
  readonly checkpointId: string;
  readonly path: string;
  readonly beforeContent: string | null;
  readonly afterContent: string | null;
  readonly createdAt: number;
}

export interface CloseTabResult {
  readonly closed: boolean;
  readonly dirtyPaths: readonly string[];
  readonly tabs: readonly TabInfo[];
}

export interface SwitchWorkspaceResult {
  readonly switched: boolean;
  readonly dirtyPaths: readonly string[];
}

export interface CodingUiDescriptor {
  readonly id: string;
  readonly type: string;
  readonly slot: string;
  readonly props?: Record<string, unknown>;
  readonly bind?: Record<string, string>;
  readonly onAction?: Record<
    string,
    { readonly command: string; readonly args?: Record<string, unknown> }
  >;
}
