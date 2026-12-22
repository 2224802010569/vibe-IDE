import { BrowserWindow } from "electron";
import path from "node:path";

export function createMainWindow(params: {
  readonly devServerUrl?: string;
  readonly viteName: string;
}): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (params.devServerUrl) {
    void mainWindow.loadURL(params.devServerUrl);
  } else {
    void mainWindow.loadFile(
      path.join(__dirname, `../renderer/${params.viteName}/index.html`),
    );
  }

  mainWindow.webContents.openDevTools({ mode: "detach" });
  return mainWindow;
}
