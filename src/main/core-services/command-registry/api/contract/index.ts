import type {
  RegistryItem,
  RegistryKind,
} from '../../../../../../shared/contract';
import type {
  CommandInvokeInput,
  RegisterEntryInput,
  SnapshotQuery,
} from '../../obj/entity';

export type {
  CommandHandler,
  CommandInvokeInput,
  RegisterEntryInput,
  SnapshotQuery,
} from '../../obj/entity';

export interface CommandRegistryService {
  register(input: RegisterEntryInput): () => void;
  unregisterByOwner(owner: string): readonly string[];
  unregisterItem(params: {
    readonly kind: RegistryKind;
    readonly name: string;
    readonly owner: string;
  }): boolean;
  snapshot(query?: SnapshotQuery): readonly RegistryItem[];
  invoke<T = unknown>(input: CommandInvokeInput): Promise<T>;
}
