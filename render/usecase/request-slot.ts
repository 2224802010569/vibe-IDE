import type { RendererPorts } from '../api/ports';
import {
  allocateSlot,
  type SlotAllocationResult,
  type SlotEntry,
  type SlotSpec,
  type UiDescriptor,
} from '../domain';

export class SlotManager {
  private readonly specs = new Map<string, SlotSpec>();
  private readonly entries = new Map<string, readonly SlotEntry[]>();
  private readonly ports: RendererPorts;

  constructor(params: {
    readonly ports: RendererPorts;
    readonly slots: readonly SlotSpec[];
  }) {
    this.ports = params.ports;
    for (const slot of params.slots) {
      this.specs.set(slot.id, slot);
      this.entries.set(slot.id, []);
    }
  }

  async requestSlot(input: {
    readonly owner: string;
    readonly slotId: string;
    readonly descriptor: UiDescriptor;
    readonly priority?: number;
  }): Promise<SlotAllocationResult> {
    const spec = this.specs.get(input.slotId);
    if (!spec) {
      return {
        granted: [],
        rejected: [
          { owner: input.owner, reason: `Unknown slot "${input.slotId}"` },
        ],
      };
    }

    const current = this.entries.get(input.slotId) ?? [];
    const result = allocateSlot({
      slot: spec,
      requests: [
        {
          owner: input.owner,
          slotId: input.slotId,
          descriptor: input.descriptor,
          priority: input.priority,
        },
      ],
      current,
    });

    this.entries.set(input.slotId, result.granted);
    await this.ports.command.invoke({
      name: 'ui.slot.request',
      args: {
        owner: input.owner,
        slotId: input.slotId,
        descriptor: input.descriptor,
      },
    });
    return result;
  }

  async releaseSlot(input: {
    readonly owner: string;
    readonly slotId: string;
  }): Promise<void> {
    const current = this.entries.get(input.slotId) ?? [];
    this.entries.set(
      input.slotId,
      current.filter((entry) => entry.owner !== input.owner),
    );
    await this.ports.command.invoke({
      name: 'ui.slot.release',
      args: { owner: input.owner, slotId: input.slotId },
    });
  }

  removeOwner(owner: string): void {
    for (const [slotId, current] of this.entries.entries()) {
      this.entries.set(
        slotId,
        current.filter((entry) => entry.owner !== owner),
      );
    }
  }

  getSlotEntries(slotId: string): readonly SlotEntry[] {
    return this.entries.get(slotId) ?? [];
  }
}
