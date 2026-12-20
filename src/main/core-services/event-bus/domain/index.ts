import type { Scope } from '../../../../../shared/contract';
import { EVENT_BUS_CONSTS } from '../obj/const';
import type { BusEvent, EventFilter } from '../obj/entity';

function scopesMatch(a: Scope, b: Scope): boolean {
  if (a.kind !== b.kind) {
    return false;
  }
  if (a.kind === 'workspace' && b.kind === 'workspace') {
    return a.workspaceId === b.workspaceId;
  }
  return true;
}

export function isEventNamespaceAllowed(params: {
  readonly owner: string;
  readonly eventType: string;
}): boolean {
  if (params.owner === EVENT_BUS_CONSTS.KERNEL_OWNER) {
    return true;
  }
  if (params.owner.startsWith('ext.')) {
    return params.eventType.startsWith(`${params.owner}.`);
  }
  return params.owner.startsWith('core.');
}

export function matchesEventFilter(params: {
  readonly event: BusEvent;
  readonly filter?: EventFilter;
}): boolean {
  const { event, filter } = params;
  if (!filter) {
    return true;
  }
  if (filter.owner && event.owner !== filter.owner) {
    return false;
  }
  if (
    filter.scope &&
    (!event.scope || !scopesMatch(event.scope, filter.scope))
  ) {
    return false;
  }
  if (filter.keyPrefix) {
    const keys = event.keys ?? [];
    if (!keys.some((k) => k.startsWith(filter.keyPrefix!))) {
      return false;
    }
  }
  return true;
}
