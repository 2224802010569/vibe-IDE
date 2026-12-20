import type { BridgeResponseEnvelope, IpcSender } from '../../obj/entity';

export type {
  BridgeChannel,
  BridgeRequestEnvelope,
  BridgeResponseEnvelope,
  IpcSender,
  RendererEvent,
} from '../../obj/entity';

export interface IpcBridgeService {
  handleInvoke(params: {
    readonly sender: IpcSender;
    readonly rawEnvelope: unknown;
  }): Promise<BridgeResponseEnvelope>;
  cleanupSender(senderId: number): void;
  dispose(): void;
}
