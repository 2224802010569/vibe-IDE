import type { RendererErrorCode } from '../../../../../../shared/contract';

export type GateAction =
  | 'state.read'
  | 'state.write'
  | 'slot.request'
  | 'command.invoke'
  | 'event.publish'
  | 'process.spawn';

export interface GateCheckInput {
  readonly owner: string;
  readonly action: GateAction;
  readonly target: string;
}

export type GateCheckResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly code: RendererErrorCode;
      readonly reason: string;
    };
