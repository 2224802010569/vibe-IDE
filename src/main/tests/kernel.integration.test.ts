import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createKernel } from '../kernel';

test('kernel boots coding module dynamically, invokes command via ipcBridge, and unloads cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-kernel-test-'));
  const storageDir = path.join(tmpDir, 'storage');
  const workspaceDir = path.join(tmpDir, 'workspace');
  fs.mkdirSync(workspaceDir, { recursive: true });
  fs.writeFileSync(path.join(workspaceDir, 'hello.txt'), 'hi', 'utf8');

  const kernel = createKernel({
    storageDir,
    initialWorkspaceId: 'ws-test',
    initialWorkspaceRoot: workspaceDir,
  });

  try {
    // Boot from repo root so module-loader discovers coding/ via module.json
    const repoRoot = path.resolve(process.cwd());
    await kernel.boot([repoRoot]);

    const loadedIds = kernel.moduleLoader
      .listLoaded()
      .map((m) => m.manifest.id);
    assert.ok(loadedIds.includes('core.coding'));

    const res = await kernel.ipcBridge.handleInvoke({
      sender: { id: 99, send: () => {} },
      rawEnvelope: {
        channel: 'command.invoke',
        requestId: 'req-1',
        payload: {
          name: 'core.coding.tree.list',
          args: { dirPath: '' },
        },
      },
    });
    assert.equal(res.ok, true);
    assert.ok(Array.isArray(res.result));

    // Verify dynamic unload removes coding commands and slots cleanly
    const stopped = await kernel.moduleLoader.stopModule('core.coding');
    assert.equal(stopped, true);
    assert.equal(
      kernel.commandRegistry.snapshot({ owner: 'core.coding' }).length,
      0,
    );
  } finally {
    await kernel.shutdown();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
