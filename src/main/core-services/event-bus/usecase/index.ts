import type { StorageChangedEvent } from '../../../../../shared/contract';
import { createLogger } from '../../../../../shared/log';
import type { EventBusService } from '../api/contract';
import { assertPublishAllowed } from '../api/gate';
import type { EventBusPermissionPort } from '../api/ports';
import { matchesEventFilter } from '../domain';
import { EVENT_BUS_CONSTS } from '../obj/const';
import type { BusEvent, EventFilter, EventHandler } from '../obj/entity';
import { EventBusError } from '../obj/error';

const log = createLogger({
  task: 'bus',
  module: 'event-bus',
  file: 'usecase',
});

interface SubscriberEntry {
  readonly filter?: EventFilter;
  readonly handler: EventHandler<BusEvent>;
}

export function createEventBusService(options?: {
  readonly permission?: EventBusPermissionPort;
}): EventBusService {
  const subscribers = new Map<string, Set<SubscriberEntry>>();

  const emitToBucket = (typeKey: string, event: BusEvent): void => {
    const bucket = subscribers.get(typeKey);
    if (!bucket) {
      return;
    }
    for (const sub of bucket) {
      if (!matchesEventFilter({ event, filter: sub.filter })) {
        continue;
      }
      try {
        sub.handler(event);
      } catch (error) {
        log('subscriber handler failed', {
          type: event.type,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  };

  return {
    publish(params) {
      const validated = assertPublishAllowed({
        input: params,
        permission: options?.permission,
      });
      const enriched: BusEvent = {
        ...validated.event,
        owner: validated.event.owner ?? validated.owner,
        timestamp: validated.event.timestamp ?? Date.now(),
      };
      emitToBucket(enriched.type, enriched);
      emitToBucket(EVENT_BUS_CONSTS.WILDCARD_TYPE, enriched);
    },

    subscribe(params) {
      let bucket = subscribers.get(params.type);
      if (!bucket) {
        bucket = new Set();
        subscribers.set(params.type, bucket);
      }
      if (bucket.size >= EVENT_BUS_CONSTS.MAX_SUBSCRIBERS_PER_TYPE) {
        throw new EventBusError({
          code: 'PERMISSION_DENIED',
          message: `Subscriber limit exceeded for "${params.type}"`,
        });
      }
      const entry: SubscriberEntry = {
        filter: params.filter,
        handler: params.handler as EventHandler<BusEvent>,
      };
      bucket.add(entry);
      return () => {
        bucket?.delete(entry);
        if (bucket && bucket.size === 0) {
          subscribers.delete(params.type);
        }
      };
    },

    bridgeStorage(event: StorageChangedEvent) {
      this.publish({
        owner: EVENT_BUS_CONSTS.KERNEL_OWNER,
        event: { ...event },
      });
    },

    clear() {
      subscribers.clear();
    },
  };
}
