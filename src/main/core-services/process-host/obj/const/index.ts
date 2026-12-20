export const PROCESS_HOST_CONSTS = {
  MAX_PROCESSES: 16,
  MAX_RESTARTS: 3,
  RESTART_DELAY_MS: 500,
  HANDSHAKE_TIMEOUT_MS: 10_000,
  HOST: '127.0.0.1',
} as const;

export const PROCESS_KINDS = ['worker', 'python'] as const;
