import assert from 'node:assert/strict';
import test from 'node:test';
import { createProcessHostService, createWsHandshakeFactory } from '../index';
import type { ProcessRunnerPort } from '../api/ports';

test('process.spawn and process.supervise restart on non-zero exit', async () => {
  let spawnCount = 0;
  let exitHandlers: Array<(code: number | null) => void> = [];

  const mockRunner: ProcessRunnerPort = {
    spawn() {
      spawnCount += 1;
      return {
        kill() {},
        onExit(handler) {
          exitHandlers.push(handler);
        },
        onError() {},
      };
    },
  };

  const host = createProcessHostService({ runner: mockRunner });
  const info = await host.spawn({
    owner: 'ext.worker',
    kind: 'worker',
    command: 'node',
    args: ['worker.js'],
    autoRestart: true,
  });

  assert.equal(info.state, 'ready');
  assert.equal(spawnCount, 1);

  exitHandlers[0]?.(1);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(spawnCount, 2);
  await host.stopAll();
});

test('process.handshake creates localhost ws server with token auth', async () => {
  const factory = createWsHandshakeFactory();
  const endpoint = await factory.create();
  assert.ok(endpoint.port > 0);
  assert.ok(endpoint.token.length > 0);
  await endpoint.close();
});
