import { app, BrowserWindow, ipcMain, shell } from 'electron';
import path from 'node:path';
import { createMainWindow } from './app';
import { IPC_CHANNELS } from './core-services/ipc-bridge';
import { createKernel } from './kernel';

export { createKernel, type KernelInstance } from './kernel';

export async function runMainApp(): Promise<void> {
  await app.whenReady();

  const workspaceRoot = process.cwd();
  const storageDir = path.join(app.getPath('userData'), 'vibe-storage');
  const kernel = createKernel({
    storageDir,
    initialWorkspaceId: 'default',
    initialWorkspaceRoot: workspaceRoot,
    trashItem: (absPath) => shell.trashItem(absPath),
  });

  ipcMain.handle(IPC_CHANNELS.INVOKE, (event, rawEnvelope) =>
    kernel.ipcBridge.handleInvoke({
      sender: {
        id: event.sender.id,
        send: (channel, payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(channel, payload);
          }
        },
        onDestroyed: (cleanup) => {
          event.sender.once('destroyed', cleanup);
        },
      },
      rawEnvelope,
    }),
  );

  const moduleRoots = [
    workspaceRoot,
    path.join(app.getPath('userData'), 'extensions'),
  ];
  await kernel.boot(moduleRoots);

  const openWindow = (): BrowserWindow =>
    createMainWindow({
      devServerUrl: MAIN_WINDOW_VITE_DEV_SERVER_URL,
      viteName: MAIN_WINDOW_VITE_NAME,
    });

  openWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      openWindow();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  let shuttingDown = false;
  app.on('before-quit', (event) => {
    if (shuttingDown) {
      return;
    }
    event.preventDefault();
    shuttingDown = true;
    void kernel.shutdown().finally(() => {
      app.quit();
    });
  });
}
