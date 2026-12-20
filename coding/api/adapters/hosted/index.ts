import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { StorageService } from '../../../../src/main/core-services/storage';
import { isIgnoredPath } from '../../../lib/ignore-match';
import { normalizeRelativePath } from '../../../lib/path-normalize';
import {
  CodingError,
  type CheckpointDiff,
  type FsChangedEvent,
  type FsChangedItem,
} from '../../contract';
import type {
  CheckpointPort,
  CodingEventBusPort,
  CodingPorts,
  CodingStatePort,
  FsDirEntry,
  FsPort,
  WatchPort,
} from '../../ports';

function resolveInRoot(params: {
  readonly rootDir: string;
  readonly relPath: string;
}): string {
  const clean = normalizeRelativePath(params.relPath);
  return clean === '' ? params.rootDir : path.join(params.rootDir, clean);
}

export function createNodeFsPort(params: {
  readonly rootDir: string;
  readonly trashItem?: (absPath: string) => Promise<void>;
}): FsPort {
  const rootReal = fs.existsSync(params.rootDir)
    ? fs.realpathSync(params.rootDir)
    : path.resolve(params.rootDir);

  return {
    async exists(relPath) {
      return fs.existsSync(resolveInRoot({ rootDir: rootReal, relPath }));
    },
    async stat(relPath) {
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
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      fs.mkdirSync(abs, { recursive: true });
    },
    async readdir(relPath): Promise<readonly FsDirEntry[]> {
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      const entries = fs.readdirSync(abs, { withFileTypes: true });
      return entries.map((entry) => {
        const entryPath = path.join(abs, entry.name);
        const s = fs.statSync(entryPath);
        return {
          name: entry.name,
          kind: entry.isDirectory() ? 'dir' : 'file',
          sizeBytes: s.size,
          mtimeMs: s.mtimeMs,
        };
      });
    },
    async rename({ fromPath, toPath }) {
      const absFrom = resolveInRoot({ rootDir: rootReal, relPath: fromPath });
      const absTo = resolveInRoot({ rootDir: rootReal, relPath: toPath });
      fs.mkdirSync(path.dirname(absTo), { recursive: true });
      fs.renameSync(absFrom, absTo);
    },
    async trash(relPath) {
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      if (!fs.existsSync(abs)) {
        return;
      }
      if (params.trashItem) {
        await params.trashItem(abs);
        return;
      }
      fs.rmSync(abs, { recursive: true, force: true });
    },
    async isInsideRoot(relPath) {
      const abs = resolveInRoot({ rootDir: rootReal, relPath });
      const checkTarget = fs.existsSync(abs) ? abs : path.dirname(abs);
      if (!fs.existsSync(checkTarget)) {
        return path.resolve(abs).startsWith(rootReal);
      }
      const realTarget = fs.realpathSync(checkTarget);
      return (
        realTarget === rootReal ||
        realTarget.startsWith(`${rootReal}${path.sep}`)
      );
    },
  };
}

export function createNodeWatchPort(params: {
  readonly rootDir: string;
  readonly debounceMs?: number;
}): WatchPort {
  return {
    watch({ onBatch }) {
      const pending = new Map<string, FsChangedItem>();
      let timer: ReturnType<typeof setTimeout> | null = null;
      const delay = params.debounceMs ?? 120;

      const watcher = fs.watch(
        params.rootDir,
        { recursive: true },
        (_eventType, filename) => {
          if (!filename) {
            return;
          }
          const relPath = String(filename).replaceAll('\\', '/');
          if (isIgnoredPath({ relPath })) {
            return;
          }
          const abs = path.join(params.rootDir, relPath);
          const kind = fs.existsSync(abs) ? 'update' : 'delete';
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
  readonly rootDir: string;
  readonly storage: StorageService;
  readonly onEvent: (event: FsChangedEvent) => void;
  readonly trashItem?: (absPath: string) => Promise<void>;
  readonly checkpoint?: CheckpointPort;
}): CodingPorts {
  const fsPort = createNodeFsPort({
    rootDir: params.rootDir,
    trashItem: params.trashItem,
  });

  const checkpoints = new Map<string, CheckpointDiff>();
  let seq = 0;

  const defaultCheckpoint: CheckpointPort = {
    async createBeforeMutation({ path: targetPath, beforeContent }) {
      seq += 1;
      const id = `cp-${Date.now()}-${seq}`;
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
      const scope = { kind: 'workspace', workspaceId } as const;
      if (
        !params.storage.list({ scope }).length &&
        defaultValue !== undefined
      ) {
        // Scope is assumed open by lifecycle; return value or default
      }
      return params.storage.get({ scope, key, defaultValue }) ?? defaultValue;
    },
    set({ workspaceId, key, value }) {
      params.storage.set({
        scope: { kind: 'workspace', workspaceId },
        key,
        value,
      });
    },
  };

  const eventBus: CodingEventBusPort = {
    emit: params.onEvent,
  };

  return {
    fs: fsPort,
    watch: createNodeWatchPort({ rootDir: params.rootDir }),
    checkpoint: params.checkpoint ?? defaultCheckpoint,
    state,
    eventBus,
  };
}
