import type { RegistryKind } from '../../../../../shared/contract';
import { REGISTRY_CONSTS } from '../obj/const';

export function buildRegistryKey(params: {
  readonly kind: RegistryKind;
  readonly name: string;
}): string {
  return `${params.kind}:${params.name}`;
}

export function isOwnerNamespaceValid(params: {
  readonly owner: string;
  readonly name: string;
}): boolean {
  if (params.owner === REGISTRY_CONSTS.KERNEL_OWNER) {
    return true;
  }
  if (params.owner.startsWith('ext.')) {
    return params.name.startsWith(`${params.owner}.`);
  }
  return params.owner.startsWith('core.');
}
