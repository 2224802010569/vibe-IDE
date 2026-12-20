import type { UiTreeNode } from '../../domain';

export type ActionDispatcher = (params: {
  readonly command: string;
  readonly args?: Record<string, unknown>;
}) => void;

export type ComponentRenderFn = (params: {
  readonly node: UiTreeNode;
  readonly dispatch: ActionDispatcher;
  readonly renderChild: (child: UiTreeNode) => HTMLElement;
}) => HTMLElement;

function renderPanel(params: {
  readonly node: UiTreeNode;
  readonly renderChild: (child: UiTreeNode) => HTMLElement;
}): HTMLElement {
  const el = document.createElement('section');
  el.className = 'vibe-panel';
  if (typeof params.node.props.title === 'string') {
    const heading = document.createElement('h3');
    heading.className = 'vibe-panel-title';
    heading.textContent = params.node.props.title;
    el.appendChild(heading);
  }
  const body = document.createElement('div');
  body.className = 'vibe-panel-body';
  for (const child of params.node.children) {
    body.appendChild(params.renderChild(child));
  }
  el.appendChild(body);
  return el;
}

function renderCard(params: {
  readonly node: UiTreeNode;
  readonly renderChild: (child: UiTreeNode) => HTMLElement;
}): HTMLElement {
  const el = document.createElement('div');
  el.className = 'vibe-card';
  if (typeof params.node.props.title === 'string') {
    const title = document.createElement('div');
    title.className = 'vibe-card-title';
    title.textContent = params.node.props.title;
    el.appendChild(title);
  }
  if (typeof params.node.props.subtitle === 'string') {
    const sub = document.createElement('div');
    sub.className = 'vibe-card-subtitle';
    sub.textContent = params.node.props.subtitle;
    el.appendChild(sub);
  }
  for (const child of params.node.children) {
    el.appendChild(params.renderChild(child));
  }
  return el;
}

function renderList(params: { readonly node: UiTreeNode }): HTMLElement {
  const items = Array.isArray(params.node.props.items)
    ? params.node.props.items
    : [];
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'vibe-list-empty';
    empty.textContent =
      typeof params.node.props.emptyText === 'string'
        ? params.node.props.emptyText
        : 'No items';
    return empty;
  }
  const ul = document.createElement('ul');
  ul.className = 'vibe-list';
  for (const item of items) {
    const li = document.createElement('li');
    li.textContent = String(item);
    ul.appendChild(li);
  }
  return ul;
}

function renderButton(params: {
  readonly node: UiTreeNode;
  readonly dispatch: ActionDispatcher;
}): HTMLElement {
  const btn = document.createElement('button');
  btn.className = 'vibe-button';
  btn.type = 'button';
  btn.textContent = String(params.node.props.label ?? 'Action');
  btn.disabled = Boolean(params.node.props.disabled);
  const clickBinding = params.node.onAction.click;
  if (clickBinding) {
    btn.addEventListener('click', () => {
      params.dispatch({
        command: clickBinding.command,
        args: clickBinding.args,
      });
    });
  }
  return btn;
}

function renderText(params: { readonly node: UiTreeNode }): HTMLElement {
  const p = document.createElement('p');
  p.className = 'vibe-text';
  p.textContent = String(params.node.props.content ?? '');
  return p;
}

function renderPlaceholder(params: { readonly node: UiTreeNode }): HTMLElement {
  const div = document.createElement('div');
  div.className = 'vibe-placeholder';
  div.textContent = `Unavailable (${params.node.owner}): ${String(
    params.node.props.reason ?? 'Invalid descriptor',
  )}`;
  return div;
}

export class UiComponentRegistry {
  private readonly renderers = new Map<string, ComponentRenderFn>([
    ['panel', (p) => renderPanel(p)],
    ['card', (p) => renderCard(p)],
    ['list', (p) => renderList(p)],
    ['button', (p) => renderButton(p)],
    ['text', (p) => renderText(p)],
    ['placeholder', (p) => renderPlaceholder(p)],
  ]);

  register(params: {
    readonly type: string;
    readonly render: ComponentRenderFn;
  }): void {
    this.renderers.set(params.type, params.render);
  }

  get(type: string): ComponentRenderFn {
    return (
      this.renderers.get(type) ??
      ((p) =>
        renderPlaceholder({
          node: {
            ...p.node,
            props: { reason: `Unknown component "${type}"` },
          },
        }))
    );
  }
}
