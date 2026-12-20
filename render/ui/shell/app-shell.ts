import type { SlotEntry, SlotSpec, UiTreeNode } from '../../domain';
import type {
  ActionDispatcher,
  UiComponentRegistry,
} from '../components/registry';
import { SlotContainer } from '../slots/slot-container';

export const CORE_SLOTS: readonly SlotSpec[] = [
  { id: 'sidebar', capacity: 4, order: 'priority' },
  { id: 'main', capacity: 4, order: 'fifo' },
  { id: 'panel', capacity: 3, order: 'fifo' },
  { id: 'statusbar', capacity: 6, order: 'priority' },
];

export class AppShell {
  readonly root: HTMLElement;
  private readonly slots = new Map<string, SlotContainer>();
  private readonly notifyArea: HTMLElement;

  constructor(params: {
    readonly registry: UiComponentRegistry;
    readonly dispatch: ActionDispatcher;
    readonly buildNode: (entry: SlotEntry) => UiTreeNode;
  }) {
    this.root = document.createElement('div');
    this.root.className = 'vibe-shell';

    const workspaceRow = document.createElement('div');
    workspaceRow.className = 'vibe-workspace-row';

    const sidebar = this.createSlot({
      slotId: 'sidebar',
      className: 'vibe-slot-sidebar',
      ...params,
    });
    const center = document.createElement('div');
    center.className = 'vibe-center-col';

    const main = this.createSlot({
      slotId: 'main',
      className: 'vibe-slot-main',
      ...params,
    });
    const panel = this.createSlot({
      slotId: 'panel',
      className: 'vibe-slot-panel',
      ...params,
    });
    const statusbar = this.createSlot({
      slotId: 'statusbar',
      className: 'vibe-slot-statusbar',
      ...params,
    });

    this.notifyArea = document.createElement('div');
    this.notifyArea.className = 'vibe-notify-area';

    center.append(main.element, panel.element);
    workspaceRow.append(sidebar.element, center);
    this.root.append(workspaceRow, statusbar.element, this.notifyArea);
  }

  renderSlot(params: {
    readonly slotId: string;
    readonly entries: readonly SlotEntry[];
  }): void {
    this.slots.get(params.slotId)?.render(params.entries);
  }

  showNotice(params: {
    readonly level: 'info' | 'warn' | 'error';
    readonly message: string;
  }): void {
    const item = document.createElement('div');
    item.className = `vibe-notice vibe-notice-${params.level}`;
    item.textContent = params.message;
    this.notifyArea.appendChild(item);
    setTimeout(() => item.remove(), 4000);
  }

  private createSlot(params: {
    readonly slotId: string;
    readonly className: string;
    readonly registry: UiComponentRegistry;
    readonly dispatch: ActionDispatcher;
    readonly buildNode: (entry: SlotEntry) => UiTreeNode;
  }): SlotContainer {
    const container = new SlotContainer(params);
    this.slots.set(params.slotId, container);
    return container;
  }
}
