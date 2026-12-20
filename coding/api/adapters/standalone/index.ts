import crypto from 'node:crypto';
import {
  getParentRelativePath,
  normalizeRelativePath,
} from '../../../lib/path-normalize';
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
  FsStat,
  WatchPort,
} from '../../ports';

interface MemNode {
  kind: 'dir' | 'file';
  bytes?: Uint8Array;
  mtimeMs: number;
}

export function createStandaloneCodingPorts(params?: {
  readonly initialFiles?: Record<string, string | Uint8Array>;
  readonly onEvent?: (event: FsChangedEvent) => void;
}): CodingPorts & {
  emitDiskChanges(changes: readonly FsChangedItem[]): void;
} {
  const nodes = new Map<string, MemNode>([
    ['', { kind: 'dir', mtimeMs: Date.now() }],
  ]);
  const watchListeners = new Set<(changes: readonly FsChangedItem[]) => void>();
  const checkpoints = new Map<string, CheckpointDiff>();
  const stateMap = new Map<string, unknown>();

  const ensureParentDirs = (relPath: string): void => {
    const parent = getParentRelativePath(relPath);
    if (parent !== '' && !nodes.has(parent)) {
      ensureParentDirs(parent);
      nodes.set(parent, { kind: 'dir', mtimeMs: Date.now() });
    }
  };

  for (const [rawPath, content] of Object.entries(params?.initialFiles ?? {})) {
    const clean = normalizeRelativePath(rawPath);
    ensureParentDirs(clean);
    const bytes =
      typeof content === 'string' ? new TextEncoder().encode(content) : content;
    nodes.set(clean, { kind: 'file', bytes, mtimeMs: Date.now() });
  }

  const fsPort: FsPort = {
    async exists(relPath) {
      return nodes.has(normalizeRelativePath(relPath));
    },
    async stat(relPath): Promise<FsStat> {
      const clean = normalizeRelativePath(relPath);
      const node = nodes.get(clean);
      if (!node) {
        throw new CodingError({
          code: 'NOT_FOUND',
          message: `Path not found: "${clean}"`,
        });
      }
      return {
        kind: node.kind,
        sizeBytes: node.bytes?.length ?? 0,
        mtimeMs: node.mtimeMs,
      };
    },
    async readBytes(relPath) {
      const clean = normalizeRelativePath(relPath);
      const node = nodes.get(clean);
      if (!node || node.kind !== 'file') {
        throw new CodingError({
          code: 'NOT_FOUND',
          message: `File not found: "${clean}"`,
        });
      }
      return node.bytes ?? new Uint8Array();
    },
    async writeAtomic({ relPath, bytes }) {
      const clean = normalizeRelativePath(relPath);
      ensureParentDirs(clean);
      nodes.set(clean, { kind: 'file', bytes, mtimeMs: Date.now() });
    },
    async mkdir(relPath) {
      const clean = normalizeRelativePath(relPath);
      ensureParentDirs(clean);
      if (!nodes.has(clean)) {
        nodes.set(clean, { kind: 'dir', mtimeMs: Date.now() });
      }
    },
    async readdir(relPath): Promise<readonly FsDirEntry[]> {
      const clean = normalizeRelativePath(relPath);
      const prefix = clean === '' ? '' : `${clean}/`;
      const result: FsDirEntry[] = [];
      for (const [nodePath, node] of nodes.entries()) {
        if (nodePath === '' || !nodePath.startsWith(prefix)) {
          continue;
        }
        const rest = nodePath.slice(prefix.length);
        if (rest !== '' && !rest.includes('/')) {
          result.push({
            name: rest,
            kind: node.kind,
            sizeBytes: node.bytes?.length,
            mtimeMs: node.mtimeMs,
          });
        }
      }
      return result;
    },
    async rename({ fromPath, toPath }) {
      const fromClean = normalizeRelativePath(fromPath);
      const toClean = normalizeRelativePath(toPath);
      const prefix = `${fromClean}/`;
      const updates: Array<[string, MemNode]> = [];
      for (const [p, node] of nodes.entries()) {
        if (p === fromClean) {
          updates.push([toClean, { ...node, mtimeMs: Date.now() }]);
          nodes.delete(p);
        } else if (p.startsWith(prefix)) {
          const next = `${toClean}/${p.slice(prefix.length)}`;
          updates.push([next, { ...node, mtimeMs: Date.now() }]);
          nodes.delete(p);
        }
      }
      if (updates.length === 0) {
        throw new CodingError({
          code: 'NOT_FOUND',
          message: `Path not found: "${fromClean}"`,
        });
      }
      ensureParentDirs(toClean);
      for (const [p, n] of updates) {
        nodes.set(p, n);
      }
    },
    async trash(relPath) {
      const clean = normalizeRelativePath(relPath);
      const prefix = `${clean}/`;
      for (const p of Array.from(nodes.keys())) {
        if (p === clean || p.startsWith(prefix)) {
          nodes.delete(p);
        }
      }
    },
    async isInsideRoot() {
      return true;
    },
  };

  const watch: WatchPort = {
    watch({ onBatch }) {
      watchListeners.add(onBatch);
      return () => {
        watchListeners.delete(onBatch);
      };
    },
  };

  const checkpoint: CheckpointPort = {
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
      const fullKey = `${workspaceId}:${key}`;
      return stateMap.has(fullKey)
        ? (stateMap.get(fullKey) as typeof defaultValue)
        : defaultValue;
    },
    set({ workspaceId, key, value }) {
      stateMap.set(`${workspaceId}:${key}`, value);
    },
  };

  const eventBus: CodingEventBusPort = {
    emit(event) {
      params?.onEvent?.(event);
    },
  };

  return {
    fs: fsPort,
    watch,
    checkpoint,
    state,
    eventBus,
    emitDiskChanges(changes) {
      for (const listener of watchListeners) {
        listener(changes);
      }
    },
  };
}
