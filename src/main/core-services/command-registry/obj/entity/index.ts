import type {
  RegistryItem,
  RegistryKind,
} from '../../../../../../shared/contract';

export type CommandHandler = (payload: unknown) => Promise<unknown> | unknown;

export interface RegisterEntryInput {
  readonly kind: RegistryKind;
  readonly name: string;
  readonly owner: string;
  readonly schema?: Record<string, unknown>;
  readonly handler?: CommandHandler;
}

export interface SnapshotQuery {
  readonly kind?: RegistryKind;
  readonly owner?: string;
}

export interface CommandInvokeInput {
  readonly owner?: string;
  readonly name: string;
  readonly args?: unknown;
}

export interface StoredRegistryEntry {
  readonly item: RegistryItem;
  readonly handler?: CommandHandler;
}
