import {
  RendererError,
  type RendererErrorCode,
} from '../../../../../../shared/contract';

export class IpcBridgeError extends RendererError {
  constructor(params: {
    readonly code: RendererErrorCode;
    readonly message: string;
  }) {
    super(params);
    this.name = 'IpcBridgeError';
  }
}
