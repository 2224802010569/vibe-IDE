export type ProcessKind = 'worker' | 'python';

export type ProcessState = 'starting' | 'ready' | 'stopped' | 'crashed';

export interface SpawnProcessInput {
  readonly owner: string;
  readonly kind: ProcessKind;
  readonly command: string;
  readonly args?: readonly string[];
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly autoRestart?: boolean;
  readonly withHandshake?: boolean;
}

export interface ProcessInfo {
  readonly id: string;
  readonly owner: string;
  readonly kind: ProcessKind;
  readonly state: ProcessState;
  readonly restarts: number;
  readonly port?: number;
}

export interface HandshakeEndpoint {
  readonly port: number;
  readonly token: string;
  close(): Promise<void>;
  send(data: unknown): boolean;
  onMessage(handler: (data: unknown) => void): () => void;
}
