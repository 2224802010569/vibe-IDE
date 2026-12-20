import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger, type Logger } from '../../../lib/log';
import {
  createStorageService,
  type StorageChangedEvent,
  type StorageService,
} from '../index';

export { assert };

export interface TestContext {
  readonly baseDir: string;
  readonly storage: StorageService;
  readonly events: StorageChangedEvent[];
  readonly log: Logger;
  cleanup(): void;
}

export function createTestContext(params: {
  readonly file: string;
}): TestContext {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-storage-test-'));
  const events: StorageChangedEvent[] = [];
  const log = createLogger({
    task: 'test',
    module: 'storage',
    file: params.file,
  });
  const storage = createStorageService({
    baseDir,
    onChanged: (event) => events.push(event),
  });

  return {
    baseDir,
    storage,
    events,
    log,
    cleanup: () => {
      storage.closeAll();
      fs.rmSync(baseDir, { recursive: true, force: true });
    },
  };
}

export async function runTestCase(params: {
  readonly file: string;
  readonly name: string;
  readonly run: (ctx: TestContext) => void | Promise<void>;
}): Promise<void> {
  const ctx = createTestContext({ file: params.file });
  try {
    await params.run(ctx);
    ctx.log(`PASS - ${params.name}`);
  } catch (error) {
    ctx.log(`FAIL - ${params.name}`, error);
    process.exitCode = 1;
  } finally {
    ctx.cleanup();
  }
}
