import type { Scope } from '../../../../../../shared/contract';

export interface BusEvent {
  readonly type: string;
  readonly owner?: string;
  readonly scope?: Scope;
  readonly keys?: readonly string[];
  readonly timestamp?: number;
  readonly [key: string]: unknown;
}

export interface EventFilter {
  readonly scope?: Scope;
  readonly owner?: string;
  readonly keyPrefix?: string;
}

export type EventHandler<T extends BusEvent = BusEvent> = (event: T) => void;

export interface SubscribeParams<T extends BusEvent = BusEvent> {
  readonly type: string;
  readonly filter?: EventFilter;
  readonly handler: EventHandler<T>;
}

export interface PublishParams {
  readonly owner: string;
  readonly event: BusEvent;
}
