import "./index.css";
import { createHostedPorts } from "./api/adapters/hosted";
import { createStandalonePorts } from "./api/adapters/standalone";
import type {
  ContributionRejectedEvent,
  RegistryChangedEvent,
  Scope,
  ScopeChangedEvent,
  StorageChangedEvent,
  UiNotifyEvent,
  VibePreloadBridge,
} from "./api/contract";
import type { RendererPorts } from "./api/ports";
import { KvMirror } from "./data/kv-mirror";
import { createRendererLogger } from "./lib/log";
import { UiComponentRegistry } from "./ui/components/registry";
import { AppShell, CORE_SLOTS } from "./ui/shell/app-shell";
import { createApplyStorageEvent } from "./usecase/apply-storage-event";
import { createBuildTree } from "./usecase/build-tree";
import { createLoadScope } from "./usecase/load-scope";
import { SlotManager } from "./usecase/request-slot";
import { createWriteOptimistic } from "./usecase/write-optimistic";
import {
  LAYOUT_KEY,
  MAIN_LAYOUT_KEY,
  activateTab,
  closeTab,
  findTab,
  normalizeLayout,
  normalizeMainLayout,
  type MainLayout,
} from "./domain";

declare global {
  interface Window {
    vibeBridge?: VibePreloadBridge;
  }
}

const log = createRendererLogger({
  task: "bootstrap",
  module: "renderer",
  file: "renderer",
});

export interface RendererRuntime {
  readonly ports: RendererPorts;
  readonly mirror: KvMirror;
  readonly slotManager: SlotManager;
  readonly shell: AppShell;
  readonly writeOptimistic: ReturnType<typeof createWriteOptimistic>;
  readonly loadScope: ReturnType<typeof createLoadScope>;
  destroy(): void;
}

function resolvePorts(): RendererPorts {
  if (typeof window !== "undefined" && window.vibeBridge) {
    return createHostedPorts(window.vibeBridge);
  }
  return createStandalonePorts();
}

export async function createRendererRuntime(params?: {
  readonly ports?: RendererPorts;
  readonly mountTarget?: HTMLElement;
}): Promise<RendererRuntime> {
  const ports = params?.ports ?? resolvePorts();
  const mirror = new KvMirror();
  const registry = new UiComponentRegistry();
  const slotManager = new SlotManager({ ports, slots: CORE_SLOTS });
  const buildTree = createBuildTree({ mirror });

  let activeScope: Scope = { kind: "app" };
  const readMain = (): MainLayout =>
    normalizeMainLayout(
      mirror.read({ scope: activeScope, key: MAIN_LAYOUT_KEY }),
    );

  const updateMain = (value: MainLayout): void => {
    writeOptimistic({ scope: activeScope, key: MAIN_LAYOUT_KEY, value });
    renderAllSlots();
  };

  const shell = new AppShell({
    registry,
    dispatch: ({ command, args }) => {
      void ports.command.invoke({ name: command, args });
    },
    tabs: {
      activate: (target) => updateMain(activateTab(readMain(), target)),
      close: (target) => {
        if (findTab(readMain(), target)?.dirty) {
          shell.showNotice({
            level: "warn",
            message: "Save the file before closing the tab",
          });
          return;
        }
        updateMain(closeTab(readMain(), target));
      },
    },
    buildNode: (entry) =>
      buildTree({
        owner: entry.owner,
        descriptor: entry.descriptor,
        scope: activeScope,
      }),
  });

  const renderAllSlots = (): void => {
    shell.applyLayout(
      normalizeLayout(mirror.read({ scope: { kind: "app" }, key: LAYOUT_KEY })),
    );
    shell.mainZone.render(readMain());
    for (const spec of CORE_SLOTS) {
      shell.renderSlot({
        slotId: spec.id,
        entries: slotManager.getSlotEntries(spec.id),
      });
    }
  };

  const loadScope = createLoadScope({ ports, mirror });
  const applyStorageEvent = createApplyStorageEvent({
    ports,
    mirror,
    reloadScope: loadScope,
  });
  const writeOptimistic = createWriteOptimistic({
    ports,
    mirror,
    onNotify: (event) => {
      shell.showNotice({ level: event.level, message: event.message });
      renderAllSlots();
    },
  });

  const unsubs: Array<() => void> = [
    ports.event.subscribe<StorageChangedEvent>({
      type: "storage.changed",
      handler: (event) => {
        void applyStorageEvent({ event }).then(() => renderAllSlots());
      },
    }),
    ports.event.subscribe<ScopeChangedEvent>({
      type: "scope.changed",
      handler: (event) => {
        for (const closed of event.closed) {
          mirror.reset({ scope: closed });
        }
        const nextWs = event.opened.find((s) => s.kind === "workspace");
        activeScope = nextWs ?? event.opened[0] ?? { kind: "app" };
        void Promise.all(
          event.opened.map((scope) => loadScope({ scope })),
        ).then(() => renderAllSlots());
      },
    }),
    ports.event.subscribe<RegistryChangedEvent>({
      type: "registry.changed",
      handler: (event) => {
        if (event.action === "removed") {
          slotManager.removeOwner(event.owner);
          renderAllSlots();
        }
      },
    }),
    ports.event.subscribe<ContributionRejectedEvent>({
      type: "contribution.rejected",
      handler: (event) => {
        shell.showNotice({
          level: "warn",
          message: `${event.owner}: ${event.reason}`,
        });
      },
    }),
    ports.event.subscribe<UiNotifyEvent>({
      type: "ui.notify",
      handler: (event) => {
        shell.showNotice({ level: event.level, message: event.message });
      },
    }),
  ];

  const scopes = await ports.state.activeScope();
  for (const scope of scopes) {
    await loadScope({ scope });
  }
  activeScope = scopes.find((s) => s.kind === "workspace") ??
    scopes[0] ?? { kind: "app" };

  if (params?.mountTarget) {
    params.mountTarget.replaceChildren(shell.root);
  }
  renderAllSlots();
  log("renderer runtime initialized", { scopes });

  return {
    ports,
    mirror,
    slotManager,
    shell,
    writeOptimistic,
    loadScope,
    destroy: () => {
      for (const unsub of unsubs) {
        unsub();
      }
      shell.root.remove();
    },
  };
}

if (typeof document !== "undefined") {
  void createRendererRuntime({ mountTarget: document.body });
}
