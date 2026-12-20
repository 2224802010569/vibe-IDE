import { contextBridge, ipcRenderer } from 'electron';
import type {
  BridgeRequestEnvelope,
  BridgeResponseEnvelope,
  RendererEvent,
  VibePreloadBridge,
} from '../shared/contract';

const IPC_INVOKE_CHANNEL = 'vibe:bridge.invoke';
const IPC_EVENT_PUSH_CHANNEL = 'vibe:event.push';

const vibeBridge: VibePreloadBridge = {
  invoke<TReq = unknown, TRes = unknown>(
    envelope: BridgeRequestEnvelope<TReq>,
  ): Promise<BridgeResponseEnvelope<TRes>> {
    return ipcRenderer.invoke(IPC_INVOKE_CHANNEL, envelope) as Promise<
      BridgeResponseEnvelope<TRes>
    >;
  },

  onEvent(listener: (event: RendererEvent) => void): () => void {
    const wrapped = (
      _ipcEvent: Electron.IpcRendererEvent,
      payload: RendererEvent,
    ): void => {
      listener(payload);
    };
    ipcRenderer.on(IPC_EVENT_PUSH_CHANNEL, wrapped);
    return () => {
      ipcRenderer.removeListener(IPC_EVENT_PUSH_CHANNEL, wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('vibeBridge', vibeBridge);
