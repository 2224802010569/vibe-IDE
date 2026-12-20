import type { RendererErrorCode } from '../../../../../../shared/contract';
import type { GateCheckInput, GateCheckResult } from '../../obj/entity';

export type {
  GateAction,
  GateCheckInput,
  GateCheckResult,
} from '../../obj/entity';

export interface PermissionGateService {
  registerOwner(params: {
    readonly owner: string;
    readonly permissions: readonly string[];
  }): void;
  unregisterOwner(owner: string): void;
  check(input: GateCheckInput): GateCheckResult;
  assert(input: GateCheckInput): void;
  reject(params: {
    readonly owner: string;
    readonly name: string;
    readonly code: RendererErrorCode;
    readonly reason: string;
  }): void;
}
