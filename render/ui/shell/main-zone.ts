import type {
  MainGroup,
  MainLayout,
  MainTab,
  SlotEntry,
  TabTarget,
  UiTreeNode,
} from "../../domain";
import type {
  ActionDispatcher,
  UiComponentRegistry,
} from "../components/registry";
import { SlotContainer } from "../slots/slot-container";

export interface TabHandlers {
  readonly activate: (target: TabTarget) => void;
  readonly close: (target: TabTarget) => void;
}

export interface MainZoneParams {
  readonly registry: UiComponentRegistry;
  readonly dispatch: ActionDispatcher;
  readonly buildNode: (entry: SlotEntry) => UiTreeNode;
  readonly tabs: TabHandlers;
}

function createButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

export class MainZone {
  readonly element = document.createElement("div");
  private readonly params: MainZoneParams;

  constructor(params: MainZoneParams) {
    this.params = params;
    this.element.className = "vibe-main-zone";
  }

  render(layout: MainLayout): void {
    this.element.style.flexDirection = layout.direction;
    if (layout.groups.length === 0) {
      this.element.replaceChildren("No file open. Pick one from the sidebar.");
      return;
    }
    this.element.replaceChildren(
      ...layout.groups.map((group) => this.renderGroup(group)),
    );
  }

  private renderGroup(group: MainGroup): HTMLElement {
    const box = document.createElement("div");
    box.className = "vibe-group";
    box.style.flexGrow = String(group.size);

    const bar = document.createElement("div");
    bar.className = "vibe-tab-bar";
    bar.append(...group.tabs.map((tab) => this.renderTab(group, tab)));
    box.append(bar);

    const active = group.tabs.find((t) => t.id === group.activeTabId);
    if (active) {
      box.append(this.renderContent(active));
    }
    return box;
  }

  private renderTab(group: MainGroup, tab: MainTab): HTMLElement {
    const target = { groupId: group.id, tabId: tab.id };
    const item = document.createElement("div");
    item.className = "vibe-tab";
    item.classList.toggle("is-active", tab.id === group.activeTabId);

    const title = tab.dirty ? `${tab.title} •` : tab.title;
    const open = createButton(title, () => this.params.tabs.activate(target));
    const close = createButton("×", () => this.params.tabs.close(target));
    close.setAttribute("aria-label", `Close ${tab.title}`);
    item.append(open, close);
    return item;
  }

  private renderContent(tab: MainTab): HTMLElement {
    const container = new SlotContainer({
      ...this.params,
      slotId: "main",
      className: "vibe-tab-content",
    });
    container.render([
      { owner: tab.owner, descriptor: tab.content, priority: 0 },
    ]);
    return container.element;
  }
}
