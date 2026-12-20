import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isIgnoredPath } from '../../../lib/ignore-match';
import { normalizeRelativePath } from '../../../lib/path-normalize';
import {
  CodingError,
  WATCH_CONFIG,
  WATCH_IGNORE_PATTERNS,
  type CheckpointDiff,
  type FsChangedEvent,
  type FsChangedItem,
} from '../../../obj';
import type {
  CheckpointPort,
  CodingEventBusPort,
  CodingPorts,
  CodingStatePort,
  FsDirEntry,
  FsPort,
  StorageServiceLike,
  WatchPort,
} from '../../ports';

function resolveInRoot(params: {
  readonly rootDir: string;
  readonly relPath: string;
}): string {
  const clean = normalizeRelativePath(params.relPath);
  return clean === '' ? params.rootDir : path.join(params.rootDir, clean);
}

function getRootReal(rootDir: string): string {
  return fs.existsSync(rootDir)
    ? fs.realpathSync(rootDir)
    : path.resolve(rootDir);
}

function findNearestExistingAncestor(targetPath: string): string | null {
  let current = path.resolve(targetPath);
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
  return current;
}

export function createNodeFsPort(params: {
  readonly getRoot: () => string;
  readonly trashItem?: (absPath: string) => Promise<void>;
}): FsPort {
  return {
    async exists(relPath) {
      const rootReal = getRootReal(params.getRoot());
      return fs.existsSync(resolveInRoot({ rootDir: rootReal, relPath }));
    },
    async stat(relPath) {
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      if (!fs.existsSync(abs)) {
        throw new CodingError({
          code: 'NOT_FOUND',
          message: `Path not found: "${relPath}"`,
        });
      }
      const s = fs.statSync(abs);
      return {
        kind: s.isDirectory() ? 'dir' : 'file',
        sizeBytes: s.size,
        mtimeMs: s.mtimeMs,
      };
    },
    async readBytes(relPath) {
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      if (!fs.existsSync(abs)) {
        throw new CodingError({
          code: 'NOT_FOUND',
          message: `File not found: "${relPath}"`,
        });
      }
      return new Uint8Array(fs.readFileSync(abs));
    },
    async writeAtomic({ relPath, bytes }) {
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      const dir = path.dirname(abs);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = path.join(
        dir,
        `.${path.basename(abs)}.${crypto.randomUUID().slice(0, 8)}.tmp`,
      );
      fs.writeFileSync(tmp, bytes);
      fs.renameSync(tmp, abs);
    },
    async mkdir(relPath) {
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      fs.mkdirSync(abs, { recursive: true });
    },
    async readdir(relPath): Promise<readonly FsDirEntry[]> {
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      const entries = fs.readdirSync(abs, { withFileTypes: true });
      const results: FsDirEntry[] = [];
      for (const entry of entries) {
        try {
          const entryPath = path.join(abs, entry.name);
          const s = fs.lstatSync(entryPath);
          if (s.isSymbolicLink()) {
            continue;
          }
          results.push({
            name: entry.name,
            kind: s.isDirectory() ? 'dir' : 'file',
            sizeBytes: s.size,
            mtimeMs: s.mtimeMs,
          });
        } catch {
          // Skip broken entries without failing the entire directory
        }
      }
      return results;
    },
    async rename({ fromPath, toPath }) {
      const rootReal = getRootReal(params.getRoot());
      const absFrom = resolveInRoot({ rootDir: rootReal, relPath: fromPath });
      const absTo = resolveInRoot({ rootDir: rootReal, relPath: toPath });
      fs.mkdirSync(path.dirname(absTo), { recursive: true });
      fs.renameSync(absFrom, absTo);
    },
    async trash(relPath) {
      if (!params.trashItem) {
        throw new CodingError({
          code: 'INVALID_OPERATION',
          message: 'trashItem handler is required for safe deletion',
        });
      }
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      if (!fs.existsSync(abs)) {
        return;
      }
      await params.trashItem(abs);
    },
    async isInsideRoot(relPath) {
      const rootReal = getRootReal(params.getRoot());
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      const ancestor = findNearestExistingAncestor(abs);
      if (!ancestor) {
        return false;
      }
      const realAncestor = fs.realpathSync(ancestor);
      return (
        realAncestor === rootReal ||
        realAncestor.startsWith(`${rootReal}${path.sep}`)
      );
    },
  };
}

export function createNodeWatchPort(params: {
  readonly getRoot: () => string;
  readonly debounceMs?: number;
}): WatchPort {
  return {
    watch({ onBatch, onError }) {
      const rootDir = params.getRoot();
      const pending = new Map<string, FsChangedItem>();
      let timer: ReturnType<typeof setTimeout> | null = null;
      const delay = params.debounceMs ?? WATCH_CONFIG.DEBOUNCE_MS;

      const watcher = fs.watch(
        rootDir,
        { recursive: true },
        (eventType, filename) => {
          if (!filename) {
            return;
          }
          const relPath = String(filename).replaceAll('\\', '/');
          if (isIgnoredPath({ relPath, patterns: WATCH_IGNORE_PATTERNS })) {
            return;
          }
          const abs = path.join(rootDir, relPath);
          const exists = fs.existsSync(abs);
          const kind: FsChangedItem['kind'] = !exists
            ? 'delete'
            : eventType === 'rename'
              ? 'create'
              : 'update';
          pending.set(relPath, { path: relPath, kind });

          if (timer) {
            clearTimeout(timer);
          }
          timer = setTimeout(() => {
            const batch = Array.from(pending.values());
            pending.clear();
            timer = null;
            if (batch.length > 0) {
              onBatch(batch);
            }
          }, delay);
        },
      );

      watcher.on('error', (error) => {
        onError?.(error instanceof Error ? error : new Error(String(error)));
      });

      return () => {
        if (timer) {
          clearTimeout(timer);
        }
        watcher.close();
      };
    },
  };
}

export function createHostedCodingPorts(params: {
  readonly getRoot: () => string;
  readonly storage: StorageServiceLike;
  readonly onEvent: (event: FsChangedEvent) => void;
  readonly trashItem?: (absPath: string) => Promise<void>;
  readonly checkpoint?: CheckpointPort;
  readonly debounceMs?: number;
}): CodingPorts {
  const fsPort = createNodeFsPort({
    getRoot: params.getRoot,
    trashItem: params.trashItem,
  });

  const checkpoints = new Map<string, CheckpointDiff>();

  const defaultCheckpoint: CheckpointPort = {
    async createBeforeMutation({ path: targetPath, beforeContent }) {
      const id = `cp-${crypto.randomUUID()}`;
      checkpoints.set(id, {
        checkpointId: id,
        path: targetPath,
        beforeContent,
        afterContent: null,
        createdAt: Date.now(),
      });
      return id;
    },
    async recordAfterMutation({ checkpointId, afterContent }) {
      const existing = checkpoints.get(checkpointId);
      if (existing) {
        checkpoints.set(checkpointId, { ...existing, afterContent });
      }
    },
    async getDiff(checkpointId) {
      return checkpoints.get(checkpointId);
    },
    async accept(checkpointId) {
      checkpoints.delete(checkpointId);
    },
    async revert(checkpointId) {
      const diff = checkpoints.get(checkpointId);
      if (!diff) {
        throw new CodingError({
          code: 'NOT_FOUND',
          message: `Checkpoint not found: "${checkpointId}"`,
        });
      }
      if (diff.afterContent !== null && (await fsPort.exists(diff.path))) {
        const currentBytes = await fsPort.readBytes(diff.path);
        const currentText = new TextDecoder('utf-8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(currentBytes);
        if (currentText !== diff.afterContent) {
          throw new CodingError({
            code: 'FILE_CONFLICT',
            message: `Cannot revert "${diff.path}": modified after checkpoint`,
          });
        }
      }
      if (diff.beforeContent === null) {
        await fsPort.trash(diff.path);
      } else {
        await fsPort.writeAtomic({
          relPath: diff.path,
          bytes: new TextEncoder().encode(diff.beforeContent),
        });
      }
      checkpoints.delete(checkpointId);
      return diff;
    },
  };

  const state: CodingStatePort = {
    get({ workspaceId, key, defaultValue }) {
      return (
        params.storage.get({
          scope: { kind: 'workspace', workspaceId },
          key,
          defaultValue,
        }) ?? defaultValue
      );
    },
    set({ workspaceId, key, value }) {
      params.storage.set({
        scope: { kind: 'workspace', workspaceId },
        key,
        value,
      });
    },
    flush(workspaceId) {
      params.storage.flushScope?.({
        scope: { kind: 'workspace', workspaceId },
      });
    },
    switchWorkspace(workspaceId) {
      params.storage.switchWorkspace?.({ workspaceId });
    },
  };

  const eventBus: CodingEventBusPort = {
    emit: params.onEvent,
  };

  return {
    fs: fsPort,
    watch: createNodeWatchPort({
      getRoot: params.getRoot,
      debounceMs: params.debounceMs,
    }),
    checkpoint: params.checkpoint ?? defaultCheckpoint,
    state,
    eventBus,
  };
}
