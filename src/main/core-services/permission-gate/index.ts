export {
  type GateAction,
  type GateCheckInput,
  type GateCheckResult,
  type PermissionGateService,
} from './api/contract';
export type { GateRejectionSink } from './api/ports';
export { GATE_ACTIONS, GATE_CONSTS } from './obj/const';
export { PermissionGateError } from './obj/error';
export { createPermissionGateService } from './usecase';
