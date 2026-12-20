import crypto from 'node:crypto';
import { createLogger } from '../../../../../shared/log';
import { createNodeProcessRunner } from '../api/adapters/node-runner';
import { createWsHandshakeFactory } from '../api/adapters/ws-handshake';
import type { ProcessHostService } from '../api/contract';
import { assertValidSpawnInput } from '../api/gate';
import type {
  HandshakeFactoryPort,
  ProcessGatePort,
  ProcessRunnerPort,
  SpawnedChildHandle,
} from '../api/ports';
import { canSpawnMore, shouldRestartProcess } from '../domain';
import { PROCESS_HOST_CONSTS } from '../obj/const';
import type {
  HandshakeEndpoint,
  ProcessInfo,
  ProcessState,
  SpawnProcessInput,
} from '../obj/entity';
import { ProcessHostError } from '../obj/error';

const log = createLogger({
  task: 'process',
  module: 'process-host',
  file: 'usecase',
});

interface ManagedProcess {
  readonly id: string;
  readonly input: SpawnProcessInput;
  state: ProcessState;
  restarts: number;
  stoppedByHost: boolean;
  child: SpawnedChildHandle | null;
  handshake?: HandshakeEndpoint;
  restartTimer?: ReturnType<typeof setTimeout>;
}

function toProcessInfo(entry: ManagedProcess): ProcessInfo {
  return {
    id: entry.id,
    owner: entry.input.owner,
    kind: entry.input.kind,
    state: entry.state,
    restarts: entry.restarts,
    port: entry.handshake?.port,
  };
}

export function createProcessHostService(options?: {
  readonly runner?: ProcessRunnerPort;
  readonly handshakeFactory?: HandshakeFactoryPort;
  readonly gate?: ProcessGatePort;
}): ProcessHostService {
  const runner = options?.runner ?? createNodeProcessRunner();
  const handshakeFactory =
    options?.handshakeFactory ?? createWsHandshakeFactory();
  const processes = new Map<string, ManagedProcess>();

  const launchChild = (entry: ManagedProcess): void => {
    const env: Record<string, string> = { ...entry.input.env };
    if (entry.handshake) {
      env.VIBE_WS_PORT = String(entry.handshake.port);
      env.VIBE_WS_TOKEN = entry.handshake.token;
    }

    const child = runner.spawn({
      kind: entry.input.kind,
      command: entry.input.command,
      args: entry.input.args ?? [],
      cwd: entry.input.cwd,
      env,
    });
    entry.child = child;
    entry.state = 'ready';

    child.onError((error) => {
      log('process error', { id: entry.id, message: error.message });
    });

    child.onExit((exitCode) => {
      entry.child = null;
      if (entry.stoppedByHost) {
        entry.state = 'stopped';
        return;
      }
      entry.state = exitCode === 0 ? 'stopped' : 'crashed';
      const restart = shouldRestartProcess({
        autoRestart: entry.input.autoRestart ?? false,
        restarts: entry.restarts,
        exitCode,
        stoppedByHost: entry.stoppedByHost,
      });
      if (!restart) {
        return;
      }
      entry.restarts += 1;
      log('restarting process', { id: entry.id, attempt: entry.restarts });
      entry.restartTimer = setTimeout(() => {
        if (!entry.stoppedByHost) {
          launchChild(entry);
        }
      }, PROCESS_HOST_CONSTS.RESTART_DELAY_MS);
    });
  };

  const stopEntry = async (entry: ManagedProcess): Promise<void> => {
    entry.stoppedByHost = true;
    if (entry.restartTimer) {
      clearTimeout(entry.restartTimer);
      entry.restartTimer = undefined;
    }
    entry.child?.kill();
    entry.child = null;
    entry.state = 'stopped';
    if (entry.handshake) {
      await entry.handshake.close();
      entry.handshake = undefined;
    }
    processes.delete(entry.id);
  };

  return {
    async spawn(input) {
      const valid = assertValidSpawnInput({ input, gate: options?.gate });
      if (!canSpawnMore(processes.size)) {
        throw new ProcessHostError({
          code: 'PERMISSION_DENIED',
          message: `Process limit (${PROCESS_HOST_CONSTS.MAX_PROCESSES}) reached`,
        });
      }

      const id = `proc-${crypto.randomUUID().slice(0, 8)}`;
      const handshake = valid.withHandshake
        ? await handshakeFactory.create()
        : undefined;

      const entry: ManagedProcess = {
        id,
        input: valid,
        state: 'starting',
        restarts: 0,
        stoppedByHost: false,
        child: null,
        handshake,
      };
      processes.set(id, entry);
      launchChild(entry);
      log('spawned process', {
        id,
        owner: valid.owner,
        kind: valid.kind,
        port: handshake?.port,
      });
      return toProcessInfo(entry);
    },

    async stop(processId) {
      const entry = processes.get(processId);
      if (!entry) {
        return false;
      }
      await stopEntry(entry);
      return true;
    },

    async stopByOwner(owner) {
      const targets = Array.from(processes.values()).filter(
        (p) => p.input.owner === owner,
      );
      for (const entry of targets) {
        await stopEntry(entry);
      }
      return targets.length;
    },

    async stopAll() {
      for (const entry of Array.from(processes.values())) {
        await stopEntry(entry);
      }
    },

    list() {
      return Array.from(processes.values()).map(toProcessInfo);
    },

    get(processId) {
      const entry = processes.get(processId);
      return entry ? toProcessInfo(entry) : undefined;
    },
  };
}
