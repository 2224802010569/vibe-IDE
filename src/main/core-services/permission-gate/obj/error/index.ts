import {
  RendererError,
  type RendererErrorCode,
} from '../../../../../../shared/contract';

export class PermissionGateError extends RendererError {
  constructor(params: {
    readonly code: RendererErrorCode;
    readonly message: string;
  }) {
    super(params);
    this.name = 'PermissionGateError';
  }
}
