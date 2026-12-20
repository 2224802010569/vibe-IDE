import {
  RendererError,
  type RendererErrorCode,
} from '../../../../../../shared/contract';

export class ProcessHostError extends RendererError {
  constructor(params: {
    readonly code: RendererErrorCode;
    readonly message: string;
  }) {
    super(params);
    this.name = 'ProcessHostError';
  }
}
