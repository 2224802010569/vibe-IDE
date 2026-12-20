import { GATE_CONSTS } from '../obj/const';
import type { GateAction } from '../obj/entity';

function matchesPattern(params: {
  readonly pattern: string;
  readonly target: string;
}): boolean {
  if (params.pattern === GATE_CONSTS.WILDCARD) {
    return true;
  }
  if (params.pattern.endsWith('.*')) {
    const prefix = params.pattern.slice(0, -1);
    return params.target.startsWith(prefix);
  }
  if (params.pattern.endsWith('*')) {
    const prefix = params.pattern.slice(0, -1);
    return params.target.startsWith(prefix);
  }
  return params.pattern === params.target;
}

export function isPermissionGranted(params: {
  readonly owner: string;
  readonly action: GateAction;
  readonly target: string;
  readonly permissions: readonly string[];
}): boolean {
  if (params.owner === GATE_CONSTS.KERNEL_OWNER) {
    return true;
  }

  for (const perm of params.permissions) {
    if (perm === GATE_CONSTS.WILDCARD || perm === params.action) {
      return true;
    }
    const colonIdx = perm.indexOf(':');
    if (colonIdx !== -1) {
      const permAction = perm.slice(0, colonIdx);
      const permPattern = perm.slice(colonIdx + 1);
      if (
        permAction === params.action &&
        matchesPattern({ pattern: permPattern, target: params.target })
      ) {
        return true;
      }
    }
    if (params.action === 'slot.request' && perm === `slot.${params.target}`) {
      return true;
    }
  }

  return false;
}
