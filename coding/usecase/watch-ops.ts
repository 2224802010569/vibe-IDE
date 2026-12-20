import type { CodingPorts, UiStatePort } from '../api/ports';
import { createLogger } from '../lib/log';
import { EVENTS, WATCH_CONFIG, type SwitchWorkspaceResult } from '../obj';
import type { BufferOps } from './buffer-ops';

const log = createLogger({
  task: 'watch',
  module: 'coding',
  file: 'watch-ops.ts',
});

export class WatchOps {
  private stopHandle: (() => void) | null = null;
  private readonly selfMutations = new Map<string, number>();
  private readonly ports: CodingPorts;
  private readonly bufferOps: BufferOps;
  private readonly uiState: UiStatePort;
  private readonly getWorkspaceId: () => string;
  private readonly setWorkspaceId: (workspaceId: string) => void;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly bufferOps: BufferOps;
    readonly uiState: UiStatePort;
    readonly getWorkspaceId: () => string;
    readonly setWorkspaceId: (workspaceId: string) => void;
  }) {
    this.ports = params.ports;
    this.bufferOps = params.bufferOps;
    this.uiState = params.uiState;
    this.getWorkspaceId = params.getWorkspaceId;
    this.setWorkspaceId = params.setWorkspaceId;
  }

  recordSelfMutation(relPath: string): void {
    this.selfMutations.set(
      relPath,
      Date.now() + WATCH_CONFIG.SELF_MUTATION_TTL_MS,
    );
  }

  startWatching(workspaceId: string): void {
    this.stopWatching();
    this.setWorkspaceId(workspaceId);

    this.stopHandle = this.ports.watch.watch({
      onBatch: (changes) => {
        const now = Date.now();
        const external = changes.filter((item) => {
          const expiresAt = this.selfMutations.get(item.path);
          if (expiresAt === undefined) {
            return true;
          }
          if (now <= expiresAt) {
            return false;
          }
          this.selfMutations.delete(item.path);
          return true;
        });

        if (external.length === 0) {
          return;
        }
        void this.bufferOps.handleDiskChanges(external);
        this.ports.eventBus.emit({
          type: EVENTS.FS_CHANGED,
          workspaceId,
          changes: external,
          timestamp: now,
        });
      },
      onError: (error) => {
        log('watcher error', error);
      },
    });
    log(`started watching workspace ${workspaceId}`);
  }

  stopWatching(): void {
    if (this.stopHandle) {
      this.stopHandle();
      this.stopHandle = null;
    }
  }

  async switchWorkspace(params: {
    readonly workspaceId: string;
    readonly force?: boolean;
  }): Promise<SwitchWorkspaceResult> {
    const dirty = this.bufferOps.getDirtyTabs();
    if (dirty.length > 0 && !params.force) {
      return {
        switched: false,
        dirtyPaths: dirty.map((b) => b.path),
      };
    }

    this.uiState.flush(this.getWorkspaceId());
    this.stopWatching();
    this.bufferOps.clearAll();
    this.uiState.switchWorkspace(params.workspaceId);
    this.startWatching(params.workspaceId);
    await this.bufferOps.restoreTabs(params.workspaceId);
    log(`switched workspace to ${params.workspaceId}`);

    return {
      switched: true,
      dirtyPaths: [],
    };
  }
}
