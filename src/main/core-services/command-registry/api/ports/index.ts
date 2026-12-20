import type { RegistryChangedEvent } from '../../../../../../shared/contract';

export interface RegistryEventSink {
  emitChanged(event: RegistryChangedEvent): void;
}

export interface RegistryGatePort {
  assertInvokeAllowed(params: {
    readonly owner: string;
    readonly command: string;
  }): void;
}
