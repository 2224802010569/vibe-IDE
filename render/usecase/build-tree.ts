import type { Scope } from '../api/contract';
import { validateDescriptor } from '../api/gate';
import type { KvMirror } from '../data/kv-mirror';
import {
  resolveBinding,
  type ComponentSchema,
  type UiDescriptor,
  type UiTreeNode,
} from '../domain';

function makePlaceholderNode(params: {
  readonly owner: string;
  readonly id: string;
  readonly reason: string;
}): UiTreeNode {
  return {
    id: params.id,
    owner: params.owner,
    type: 'placeholder',
    props: { reason: params.reason },
    onAction: {},
    children: [],
    isPlaceholder: true,
  };
}

function buildNodeRecursive(params: {
  readonly owner: string;
  readonly descriptor: UiDescriptor;
  readonly scope: Scope;
  readonly mirror: KvMirror;
  readonly path: string;
}): UiTreeNode {
  const id = params.descriptor.id ?? `${params.owner}:${params.path}`;
  const resolvedProps = resolveBinding({
    descriptor: params.descriptor,
    read: (key) => params.mirror.read({ scope: params.scope, key }),
  });

  const children = (params.descriptor.children ?? []).map((child, index) =>
    buildNodeRecursive({
      owner: params.owner,
      descriptor: child,
      scope: params.scope,
      mirror: params.mirror,
      path: `${params.path}.${index}`,
    }),
  );

  return {
    id,
    owner: params.owner,
    type: params.descriptor.type,
    props: resolvedProps,
    onAction: params.descriptor.onAction ?? {},
    children,
  };
}

export function createBuildTree(params: {
  readonly mirror: KvMirror;
  readonly catalog?: ReadonlyMap<string, ComponentSchema>;
}) {
  return function buildTree(input: {
    readonly owner: string;
    readonly descriptor: UiDescriptor;
    readonly scope: Scope;
  }): UiTreeNode {
    const validation = validateDescriptor({
      owner: input.owner,
      descriptor: input.descriptor,
      catalog: params.catalog,
    });

    if (!validation.ok) {
      return makePlaceholderNode({
        owner: input.owner,
        id: input.descriptor.id ?? `${input.owner}:invalid`,
        reason: validation.errors.join('; '),
      });
    }

    return buildNodeRecursive({
      owner: input.owner,
      descriptor: input.descriptor,
      scope: input.scope,
      mirror: params.mirror,
      path: '0',
    });
  };
}
