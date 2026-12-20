import { createLogger } from '../../../shared/log';
import type { StorageService } from '../core-services/storage';

const log = createLogger({
  task: 'boot',
  module: 'app',
  file: 'lifecycle',
});

export function assertNodeSqliteSupported(): void {
  const [majorStr, minorStr] = process.versions.node.split('.');
  const major = Number(majorStr ?? 0);
  const minor = Number(minorStr ?? 0);
  if (major < 22 || (major === 22 && minor < 5)) {
    throw new Error(
      `Node >= 22.5.0 required for node:sqlite (found ${process.versions.node})`,
    );
  }
  log('runtime versions verified', {
    node: process.versions.node,
    electron: process.versions.electron ?? 'none',
  });
}

export function startFlushTicker(params: {
  readonly storage: StorageService;
  readonly intervalMs?: number;
}): () => void {
  const intervalMs = params.intervalMs ?? 30_000;
  const timer = setInterval(() => {
    try {
      params.storage.flushAll();
    } catch (error) {
      log('periodic flush failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, intervalMs);

  timer.unref?.();
  return () => clearInterval(timer);
}
