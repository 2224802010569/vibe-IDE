import type { ProcessInfo, SpawnProcessInput } from '../../obj/entity';

export type {
  HandshakeEndpoint,
  ProcessInfo,
  ProcessKind,
  ProcessState,
  SpawnProcessInput,
} from '../../obj/entity';

export interface ProcessHostService {
  spawn(input: SpawnProcessInput): Promise<ProcessInfo>;
  stop(processId: string): Promise<boolean>;
  stopByOwner(owner: string): Promise<number>;
  stopAll(): Promise<void>;
  list(): readonly ProcessInfo[];
  get(processId: string): ProcessInfo | undefined;
}
