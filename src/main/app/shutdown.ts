import { createLogger } from '../../../shared/log';
import type { IpcBridgeService } from '../core-services/ipc-bridge';
import type { ModuleLoaderService } from '../core-services/module-loader';
import type { ProcessHostService } from '../core-services/process-host';
import type { StorageService } from '../core-services/storage';

const log = createLogger({
  task: 'shutdown',
  module: 'app',
  file: 'shutdown',
});

export async function shutdownKernel(params: {
  readonly stopFlushTicker: () => void;
  readonly moduleLoader: ModuleLoaderService;
  readonly processHost: ProcessHostService;
  readonly ipcBridge: IpcBridgeService;
  readonly storage: StorageService;
}): Promise<void> {
  params.stopFlushTicker();
  await params.moduleLoader.stopAll();
  await params.processHost.stopAll();
  params.ipcBridge.dispose();
  params.storage.flushAll();
  params.storage.closeAll();
  log('kernel shutdown complete');
}
