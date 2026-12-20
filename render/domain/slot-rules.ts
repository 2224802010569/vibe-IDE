import type {
  SlotAllocationResult,
  SlotEntry,
  SlotRequest,
  SlotSpec,
} from './types';

function sortEntries(params: {
  readonly entries: readonly SlotEntry[];
  readonly order: SlotSpec['order'];
}): readonly SlotEntry[] {
  if (params.order === 'fifo') {
    return params.entries;
  }
  return [...params.entries].sort((a, b) => b.priority - a.priority);
}

export function allocateSlot(params: {
  readonly slot: SlotSpec;
  readonly requests: readonly SlotRequest[];
  readonly current: readonly SlotEntry[];
}): SlotAllocationResult {
  const byOwner = new Map<string, SlotEntry>();
  for (const item of params.current) {
    byOwner.set(item.owner, item);
  }
  for (const req of params.requests) {
    byOwner.set(req.owner, {
      owner: req.owner,
      descriptor: req.descriptor,
      priority: req.priority ?? 0,
    });
  }

  const ordered = sortEntries({
    entries: Array.from(byOwner.values()),
    order: params.slot.order,
  });

  const granted = ordered.slice(0, params.slot.capacity);
  const rejected = ordered.slice(params.slot.capacity).map((item) => ({
    owner: item.owner,
    reason: `Slot "${params.slot.id}" reached capacity (${params.slot.capacity})`,
  }));

  return { granted, rejected };
}
