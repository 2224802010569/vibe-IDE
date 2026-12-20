import type {
  BridgeChannel,
  BridgeRequestEnvelope,
  BridgeResponseEnvelope,
  RendererEvent,
} from '../../../../../../shared/contract';

export type {
  BridgeChannel,
  BridgeRequestEnvelope,
  BridgeResponseEnvelope,
  RendererEvent,
};

export interface IpcSender {
  readonly id: number;
  send(channel: string, payload: RendererEvent): void;
  onDestroyed?(cleanup: () => void): void;
}
