import type { SlotEntry, UiTreeNode } from '../../domain';
import { createRendererLogger } from '../../lib/log';
import type {
  ActionDispatcher,
  UiComponentRegistry,
} from '../components/registry';
import { renderDeclarativeNode } from '../views/declarative-view';

const log = createRendererLogger({
  task: 'renderSlot',
  module: 'renderer',
  file: 'slot-container',
});

function createSlotErrorFallback(params: {
  readonly owner: string;
  readonly slotId: string;
}): HTMLElement {
  const box = document.createElement('div');
  box.className = 'vibe-slot-error';
  box.textContent = `Extension "${params.owner}" failed to render in slot "${params.slotId}".`;
  return box;
}

export class SlotContainer {
  readonly element: HTMLElement;
  private readonly slotId: string;
  private readonly registry: UiComponentRegistry;
  private readonly dispatch: ActionDispatcher;
  private readonly buildNode: (entry: SlotEntry) => UiTreeNode;

  constructor(params: {
    readonly slotId: string;
    readonly className: string;
    readonly registry: UiComponentRegistry;
    readonly dispatch: ActionDispatcher;
    readonly buildNode: (entry: SlotEntry) => UiTreeNode;
  }) {
    this.slotId = params.slotId;
    this.registry = params.registry;
    this.dispatch = params.dispatch;
    this.buildNode = params.buildNode;
    this.element = document.createElement('div');
    this.element.className = `vibe-slot ${params.className}`;
    this.element.dataset.slotId = params.slotId;
  }

  render(entries: readonly SlotEntry[]): void {
    this.element.replaceChildren();
    for (const entry of entries) {
      try {
        const tree = this.buildNode(entry);
        const dom = renderDeclarativeNode({
          node: tree,
          registry: this.registry,
          dispatch: this.dispatch,
        });
        this.element.appendChild(dom);
      } catch (error) {
        log('slot render error boundary triggered', {
          slotId: this.slotId,
          owner: entry.owner,
          error,
        });
        this.element.appendChild(
          createSlotErrorFallback({
            owner: entry.owner,
            slotId: this.slotId,
          }),
        );
      }
    }
  }
}
