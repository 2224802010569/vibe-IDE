import type { CodingPorts } from '../api/ports';
import { createLogger } from '../lib/log';
import type { BufferOps } from './buffer-ops';

const log = createLogger({
  task: 'watch',
  module: 'coding',
  file: 'watch-ops.ts',
});

export class WatchOps {
  private stopHandle: (() => void) | null = null;
  private readonly ports: CodingPorts;
  private readonly bufferOps: BufferOps;
  private readonly setWorkspaceId: (workspaceId: string) => void;

  constructor(params: {
    readonly ports: CodingPorts;
    readonly bufferOps: BufferOps;
    readonly setWorkspaceId: (workspaceId: string) => void;
  }) {
    this.ports = params.ports;
    this.bufferOps = params.bufferOps;
    this.setWorkspaceId = params.setWorkspaceId;
  }

  startWatching(workspaceId: string): void {
    this.stopWatching();
    this.setWorkspaceId(workspaceId);

    this.stopHandle = this.ports.watch.watch({
      onBatch: (changes) => {
        void this.bufferOps.handleDiskChanges(changes);
        this.ports.eventBus.emit({
          type: 'core.coding.fs.changed',
          workspaceId,
          changes,
          timestamp: Date.now(),
        });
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

  async switchWorkspace(workspaceId: string): Promise<void> {
    this.stopWatching();
    this.bufferOps.clearAll();
    this.startWatching(workspaceId);
    await this.bufferOps.restoreTabs(workspaceId);
    log(`switched workspace to ${workspaceId}`);
  }
}
