import type { UiDescriptor } from "./types";

export const LAYOUT_KEY = "core.ui.layout";
export const MAIN_LAYOUT_KEY = "core.ui.mainLayout";

export type RegionId =
  | "topbar"
  | "activitybar"
  | "sidebar"
  | "auxbar"
  | "panel"
  | "statusbar";

export interface ShellLayout {
  readonly activitySide: "left" | "right";
  readonly visible: Readonly<Record<RegionId, boolean>>;
  readonly size: Readonly<Record<"sidebar" | "auxbar" | "panel", number>>;
}

export interface MainTab {
  readonly id: string;
  readonly owner: string;
  readonly title: string;
  readonly dirty: boolean;
  readonly content: UiDescriptor;
}

export interface MainGroup {
  readonly id: string;
  readonly size: number;
  readonly activeTabId: string | null;
  readonly tabs: readonly MainTab[];
}

export interface MainLayout {
  readonly direction: "row" | "column";
  readonly groups: readonly MainGroup[];
}

export interface TabTarget {
  readonly groupId: string;
  readonly tabId: string;
}

const DEFAULT_LAYOUT: ShellLayout = {
  activitySide: "left",
  visible: {
    topbar: true,
    activitybar: true,
    sidebar: true,
    auxbar: false,
    panel: true,
    statusbar: true,
  },
  size: { sidebar: 260, auxbar: 260, panel: 180 },
};

const EMPTY_MAIN_LAYOUT: MainLayout = { direction: "row", groups: [] };

export function normalizeLayout(value: unknown): ShellLayout {
  const raw = (value ?? {}) as Partial<ShellLayout>;
  return {
    activitySide: raw.activitySide === "right" ? "right" : "left",
    visible: { ...DEFAULT_LAYOUT.visible, ...raw.visible },
    size: { ...DEFAULT_LAYOUT.size, ...raw.size },
  };
}

export function normalizeMainLayout(value: unknown): MainLayout {
  const raw = value as Partial<MainLayout> | undefined;
  return raw?.groups ? (raw as MainLayout) : EMPTY_MAIN_LAYOUT;
}

export function findTab(layout: MainLayout, target: TabTarget) {
  const group = layout.groups.find((g) => g.id === target.groupId);
  return group?.tabs.find((t) => t.id === target.tabId);
}

export function activateTab(layout: MainLayout, target: TabTarget): MainLayout {
  const groups = layout.groups.map((g) =>
    g.id === target.groupId ? { ...g, activeTabId: target.tabId } : g,
  );
  return { ...layout, groups };
}

function removeTab(group: MainGroup, tabId: string): MainGroup {
  const tabs = group.tabs.filter((t) => t.id !== tabId);
  const keepActive = tabs.some((t) => t.id === group.activeTabId);
  const activeTabId = keepActive
    ? group.activeTabId
    : (tabs.at(-1)?.id ?? null);
  return { ...group, tabs, activeTabId };
}

export function closeTab(layout: MainLayout, target: TabTarget): MainLayout {
  const groups = layout.groups
    .map((g) => (g.id === target.groupId ? removeTab(g, target.tabId) : g))
    .filter((g) => g.tabs.length > 0);
  return { ...layout, groups };
}
