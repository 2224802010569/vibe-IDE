import type { UiDescriptor } from './types';

export function isKeyAllowed(params: {
  readonly owner: string;
  readonly key: string;
  readonly mode: 'read' | 'write';
  readonly permissions?: readonly string[];
}): boolean {
  const ownPrefix = `${params.owner}.`;
  if (params.key === params.owner || params.key.startsWith(ownPrefix)) {
    return true;
  }
  if (params.owner.startsWith('core.')) {
    return true;
  }
  if (params.mode === 'read' && params.permissions) {
    const exactPerm = `state.read:${params.key}`;
    const wildcardPerm = params.permissions.some(
      (perm) =>
        perm.startsWith('state.read:') &&
        params.key.startsWith(perm.slice('state.read:'.length)),
    );
    return params.permissions.includes(exactPerm) || wildcardPerm;
  }
  return false;
}

export function resolveBinding(params: {
  readonly descriptor: UiDescriptor;
  readonly read: (key: string) => unknown;
}): Record<string, unknown> {
  const baseProps: Record<string, unknown> = {
    ...params.descriptor.props,
  };
  const bindMap = params.descriptor.bind;
  if (!bindMap) {
    return baseProps;
  }

  for (const [propName, key] of Object.entries(bindMap)) {
    const value = params.read(key);
    if (value !== undefined) {
      baseProps[propName] = value;
    }
  }
  return baseProps;
}
