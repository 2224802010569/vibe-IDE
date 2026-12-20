import type { RendererErrorCode } from '../../../../../shared/contract';
import { createLogger } from '../../../../../shared/log';
import type { PermissionGateService } from '../api/contract';
import { parseGateCheckInput } from '../api/gate';
import type { GateRejectionSink } from '../api/ports';
import { isPermissionGranted } from '../domain';
import { GATE_CONSTS } from '../obj/const';
import type { GateCheckInput, GateCheckResult } from '../obj/entity';
import { PermissionGateError } from '../obj/error';

const log = createLogger({
  task: 'gate',
  module: 'permission-gate',
  file: 'usecase',
});

export function createPermissionGateService(options?: {
  readonly rejectionSink?: GateRejectionSink;
}): PermissionGateService {
  const ownerPermissions = new Map<string, readonly string[]>();

  const emitReject = (params: {
    readonly owner: string;
    readonly name: string;
    readonly code: RendererErrorCode;
    readonly reason: string;
  }): void => {
    log('permission rejected', {
      owner: params.owner,
      name: params.name,
      code: params.code,
    });
    options?.rejectionSink?.emitRejected({
      type: 'contribution.rejected',
      owner: params.owner,
      name: params.name,
      code: params.code,
      reason: params.reason,
      timestamp: Date.now(),
    });
  };

  return {
    registerOwner({ owner, permissions }) {
      ownerPermissions.set(owner, [...permissions]);
    },

    unregisterOwner(owner) {
      ownerPermissions.delete(owner);
    },

    check(input: GateCheckInput): GateCheckResult {
      const parsed = parseGateCheckInput(input);
      if (parsed.owner === GATE_CONSTS.KERNEL_OWNER) {
        return { ok: true };
      }

      const permissions = ownerPermissions.get(parsed.owner);
      if (!permissions) {
        const reason = `Owner "${parsed.owner}" has no registered permissions`;
        return { ok: false, code: 'PERMISSION_DENIED', reason };
      }

      const allowed = isPermissionGranted({
        owner: parsed.owner,
        action: parsed.action,
        target: parsed.target,
        permissions,
      });

      if (!allowed) {
        const reason = `Owner "${parsed.owner}" lacks "${parsed.action}" permission for "${parsed.target}"`;
        return { ok: false, code: 'PERMISSION_DENIED', reason };
      }

      return { ok: true };
    },

    assert(input: GateCheckInput): void {
      const result = this.check(input);
      if (!result.ok) {
        emitReject({
          owner: input.owner,
          name: input.target,
          code: result.code,
          reason: result.reason,
        });
        throw new PermissionGateError({
          code: result.code,
          message: result.reason,
        });
      }
    },

    reject: emitReject,
  };
}
