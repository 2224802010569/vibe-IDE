import {
  CodingError,
  type CodingActor,
  type FsChangedItem,
  type TabInfo,
} from '../api/contract';
import type { CodingUiStateStore } from '../data/ui-state';
import { markBufferDirty, markBufferSaved, type BufferState } from '../domain';
import { createLogger } from '../lib/log';
import type { FileOps } from './file-ops';

const log = createLogger({
  task: 'buffer',
  module: 'coding',
  file: 'buffer-ops.ts',
});

export class BufferOps {
  private readonly buffers = new Map<string, BufferState>();
  private readonly fileOps: FileOps;
  private readonly uiState: CodingUiStateStore;
  private readonly getWorkspaceId: () => string;

  constructor(params: {
    readonly fileOps: FileOps;
    readonly uiState: CodingUiStateStore;
    readonly getWorkspaceId: () => string;
  }) {
    this.fileOps = params.fileOps;
    this.uiState = params.uiState;
    this.getWorkspaceId = params.getWorkspaceId;
  }

  async openTab(params: {
    readonly path: string;
    readonly workspaceId?: string;
  }): Promise<BufferState> {
    const existing = this.buffers.get(params.path);
    if (existing) {
      this.setActiveTab({
        path: existing.path,
        workspaceId: params.workspaceId,
      });
      return existing;
    }

    const file = await this.fileOps.readFile({ path: params.path });
    const buffer: BufferState = {
      path: file.path,
      content: file.content,
      savedVersion: file.version,
      eol: file.eol,
      language: file.language,
      dirty: false,
      conflict: false,
    };
    this.buffers.set(file.path, buffer);
    this.setActiveTab({ path: file.path, workspaceId: params.workspaceId });
    return buffer;
  }

  editBuffer(params: {
    readonly path: string;
    readonly content: string;
  }): BufferState {
    const current = this.requireBuffer(params.path);
    const updated = markBufferDirty({
      buffer: current,
      nextContent: params.content,
    });
    this.buffers.set(current.path, updated);
    return updated;
  }

  async saveBuffer(params: {
    readonly path: string;
    readonly actor?: CodingActor;
  }): Promise<BufferState> {
    const current = this.requireBuffer(params.path);
    const result = await this.fileOps.writeFile({
      path: current.path,
      content: current.content,
      expectedVersion: current.savedVersion,
      eol: current.eol,
      actor: params.actor,
    });
    const saved = markBufferSaved({
      buffer: current,
      newVersion: result.version,
    });
    this.buffers.set(saved.path, saved);
    return saved;
  }

  closeTab(params: {
    readonly path: string;
    readonly workspaceId?: string;
  }): readonly TabInfo[] {
    this.buffers.delete(params.path);
    const wsId = params.workspaceId ?? this.getWorkspaceId();
    const remaining = this.uiState
      .getTabs(wsId)
      .filter((t) => t.path !== params.path);
    if (remaining.length > 0 && !remaining.some((t) => t.active)) {
      const last = remaining[remaining.length - 1]!;
      remaining[remaining.length - 1] = { ...last, active: true };
    }
    this.uiState.setTabs({ workspaceId: wsId, tabs: remaining });
    return remaining;
  }

  getBuffer(path: string): BufferState | undefined {
    return this.buffers.get(path);
  }

  getDirtyTabs(): readonly BufferState[] {
    return Array.from(this.buffers.values()).filter((b) => b.dirty);
  }

  async restoreTabs(workspaceId?: string): Promise<readonly BufferState[]> {
    const wsId = workspaceId ?? this.getWorkspaceId();
    const savedTabs = this.uiState.getTabs(wsId);
    const restored: BufferState[] = [];
    for (const tab of savedTabs) {
      try {
        const buf = await this.openTab({ path: tab.path, workspaceId: wsId });
        restored.push(buf);
      } catch (error) {
        log(`skipped restoring tab ${tab.path}`, error);
      }
    }
    return restored;
  }

  async handleDiskChanges(
    changes: readonly FsChangedItem[],
  ): Promise<readonly string[]> {
    const conflicted: string[] = [];
    for (const change of changes) {
      const buf = this.buffers.get(change.path);
      if (!buf) {
        continue;
      }
      if (buf.dirty) {
        this.buffers.set(buf.path, { ...buf, conflict: true });
        conflicted.push(buf.path);
        continue;
      }
      if (change.kind !== 'delete') {
        const fresh = await this.fileOps.readFile({ path: buf.path });
        this.buffers.set(buf.path, {
          ...buf,
          content: fresh.content,
          savedVersion: fresh.version,
          eol: fresh.eol,
          dirty: false,
          conflict: false,
        });
      }
    }
    return conflicted;
  }

  clearAll(): void {
    this.buffers.clear();
  }

  private setActiveTab(params: {
    readonly path: string;
    readonly workspaceId?: string;
  }): void {
    const wsId = params.workspaceId ?? this.getWorkspaceId();
    const existing = this.uiState.getTabs(wsId);
    const hasTab = existing.some((t) => t.path === params.path);
    const next: TabInfo[] = existing.map((t) => ({
      ...t,
      active: t.path === params.path,
    }));
    if (!hasTab) {
      next.push({ path: params.path, active: true });
    }
    this.uiState.setTabs({ workspaceId: wsId, tabs: next });
  }

  private requireBuffer(path: string): BufferState {
    const buf = this.buffers.get(path);
    if (!buf) {
      throw new CodingError({
        code: 'NOT_FOUND',
        message: `Buffer is not open: "${path}"`,
      });
    }
    return buf;
  }
}
