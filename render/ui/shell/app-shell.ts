import type { SlotEntry, SlotSpec, UiTreeNode } from '../../domain';
import type { RegionId, ShellLayout } from "../../domain";
import { MainZone, type TabHandlers } from "./main-zone";
import type {
  ActionDispatcher,
  UiComponentRegistry,
} from '../components/registry';
import { SlotContainer } from '../slots/slot-container';

export const CORE_SLOTS: readonly SlotSpec[] = [
  { id: "sidebar", capacity: 4, order: "priority" },
  { id: "main", capacity: 4, order: "fifo" },
  { id: "panel", capacity: 3, order: "fifo" },
  { id: "statusbar", capacity: 6, order: "priority" },
  { id: "topbar", capacity: 4, order: "priority" },
  { id: "activitybar", capacity: 12, order: "priority" },
  { id: "auxbar", capacity: 4, order: "priority" },
];

export class AppShell {
  readonly root: HTMLElement;
  private readonly slots = new Map<string, SlotContainer>();
  private readonly notifyArea: HTMLElement;

  readonly mainZone: MainZone;
  private readonly row: HTMLElement;
  private readonly regions: Record<RegionId, HTMLElement>;

  constructor(params: {
    readonly registry: UiComponentRegistry;
    readonly dispatch: ActionDispatcher;
    readonly buildNode: (entry: SlotEntry) => UiTreeNode;
    readonly tabs: TabHandlers;
  }) {
    this.root = document.createElement("div");
    this.root.className = "vibe-shell";
    this.row = document.createElement("div");
    this.row.className = "vibe-workspace-row";
    const center = document.createElement("div");
    center.className = "vibe-center-col";
    this.notifyArea = document.createElement("div");
    this.notifyArea.className = "vibe-notify-area";
    this.mainZone = new MainZone(params);

    const slot = (slotId: RegionId): HTMLElement =>
      this.createSlot({
        ...params,
        slotId,
        className: `vibe-slot-${slotId}`,
      }).element;

    this.regions = {
      topbar: slot("topbar"),
      activitybar: slot("activitybar"),
      sidebar: slot("sidebar"),
      auxbar: slot("auxbar"),
      panel: slot("panel"),
      statusbar: slot("statusbar"),
    };

    const { topbar, activitybar, sidebar, auxbar, panel, statusbar } =
      this.regions;
    center.append(this.mainZone.element, panel);
    this.row.append(activitybar, sidebar, center, auxbar);
    this.root.append(topbar, this.row, statusbar, this.notifyArea);
  }

  applyLayout(layout: ShellLayout): void {
    this.row.dataset.activitySide = layout.activitySide;
    for (const [id, element] of Object.entries(this.regions)) {
      element.hidden = !layout.visible[id as RegionId];
    }
    this.regions.sidebar.style.width = `${layout.size.sidebar}px`;
    this.regions.auxbar.style.width = `${layout.size.auxbar}px`;
    this.regions.panel.style.height = `${layout.size.panel}px`;
  }
  
  renderSlot(params: {
    readonly slotId: string;
    readonly entries: readonly SlotEntry[];
  }): void {
    this.slots.get(params.slotId)?.render(params.entries);
  }

  showNotice(params: {
    readonly level: "info" | "warn" | "error";
    readonly message: string;
  }): void {
    const item = document.createElement("div");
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
