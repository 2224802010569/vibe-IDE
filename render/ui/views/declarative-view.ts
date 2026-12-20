import type { UiTreeNode } from '../../domain';
import type {
  ActionDispatcher,
  UiComponentRegistry,
} from '../components/registry';

export function renderDeclarativeNode(params: {
  readonly node: UiTreeNode;
  readonly registry: UiComponentRegistry;
  readonly dispatch: ActionDispatcher;
}): HTMLElement {
  const renderFn = params.registry.get(params.node.type);
  return renderFn({
    node: params.node,
    dispatch: params.dispatch,
    renderChild: (child) =>
      renderDeclarativeNode({
        node: child,
        registry: params.registry,
        dispatch: params.dispatch,
      }),
  });
}
