import type { ContributionRejectedEvent } from '../../../../../../shared/contract';

export interface GateRejectionSink {
  emitRejected(event: ContributionRejectedEvent): void;
}
