import { PROCESS_HOST_CONSTS } from '../obj/const';

export function canSpawnMore(activeCount: number): boolean {
  return activeCount < PROCESS_HOST_CONSTS.MAX_PROCESSES;
}

export function shouldRestartProcess(params: {
  readonly autoRestart: boolean;
  readonly restarts: number;
  readonly exitCode: number | null;
  readonly stoppedByHost: boolean;
}): boolean {
  if (params.stoppedByHost || !params.autoRestart) {
    return false;
  }
  if (params.exitCode === 0) {
    return false;
  }
  return params.restarts < PROCESS_HOST_CONSTS.MAX_RESTARTS;
}
