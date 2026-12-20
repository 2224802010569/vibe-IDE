import type { EolStyle, TreeNode } from '../../domain';

export type CodingErrorCode =
  | 'FILE_CONFLICT'
  | 'PATH_OUTSIDE_ROOT'
  | 'FILE_TOO_LARGE'
  | 'BINARY_FILE'
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'INVALID_OPERATION';

export class CodingError extends Error {
  readonly code: CodingErrorCode;

  constructor(params: {
    readonly code: CodingErrorCode;
    readonly message: string;
  }) {
    super(params.message);
    this.code = params.code;
  }
}

export type CodingActor =
  | { readonly kind: 'user' }
  | { readonly kind: 'agent'; readonly agentId: string };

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
}

export type FsChangeKind = 'create' | 'update' | 'delete';

export interface FsChangedItem {
  readonly path: string;
  readonly kind: FsChangeKind;
}

export interface FsChangedEvent {
  readonly type: 'core.coding.fs.changed';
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

export type { TreeNode };
