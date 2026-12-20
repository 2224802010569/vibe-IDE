import { spawn } from 'node:child_process';
import type { ProcessRunnerPort, SpawnedChildHandle } from '../ports';

export function createNodeProcessRunner(): ProcessRunnerPort {
  return {
    spawn({ command, args, cwd, env }): SpawnedChildHandle {
      const child = spawn(command, [...args], {
        cwd,
        env: env ? { ...process.env, ...env } : process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return {
        kill() {
          if (!child.killed) {
            child.kill();
          }
        },
        onExit(handler) {
          child.on('exit', (code) => handler(code));
        },
        onError(handler) {
          child.on('error', handler);
        },
      };
    },
  };
}
