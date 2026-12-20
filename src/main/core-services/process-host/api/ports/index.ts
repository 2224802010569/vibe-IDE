import type { HandshakeEndpoint, ProcessKind } from '../../obj/entity';

export interface SpawnedChildHandle {
  kill(): void;
  onExit(handler: (code: number | null) => void): void;
  onError(handler: (error: Error) => void): void;
}

export interface ProcessRunnerPort {
  spawn(params: {
    readonly kind: ProcessKind;
    readonly command: string;
    readonly args: readonly string[];
    readonly cwd?: string;
    readonly env?: Readonly<Record<string, string>>;
  }): SpawnedChildHandle;
}

export interface ProcessGatePort {
  assertSpawnAllowed(params: {
    readonly owner: string;
    readonly command: string;
  }): void;
}

export interface HandshakeFactoryPort {
  create(): Promise<HandshakeEndpoint>;
}
