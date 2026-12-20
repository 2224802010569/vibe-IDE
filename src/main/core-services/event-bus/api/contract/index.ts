import type { StorageChangedEvent } from '../../../../../../shared/contract';
import type {
  BusEvent,
  PublishParams,
  SubscribeParams,
} from '../../obj/entity';

export type {
  BusEvent,
  EventFilter,
  EventHandler,
  PublishParams,
  SubscribeParams,
} from '../../obj/entity';

export interface EventBusService {
  publish(params: PublishParams): void;
  subscribe<T extends BusEvent = BusEvent>(
    params: SubscribeParams<T>,
  ): () => void;
  bridgeStorage(event: StorageChangedEvent): void;
  clear(): void;
}
