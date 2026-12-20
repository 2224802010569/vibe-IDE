import assert from 'node:assert/strict';
import test from 'node:test';
import { GATE_CONSTS, createPermissionGateService } from '../index';

test('gate.check enforces declared permissions even for core.* modules', () => {
  const rejected: unknown[] = [];
  const gate = createPermissionGateService({
    rejectionSink: { emitRejected: (e) => rejected.push(e) },
  });

  gate.registerOwner({
    owner: 'core.coding',
    permissions: ['state.read:core.coding.*', 'slot.sidebar'],
  });

  assert.equal(
    gate.check({
      owner: 'core.coding',
      action: 'state.read',
      target: 'core.coding.tabs',
    }).ok,
    true,
  );

  assert.equal(
    gate.check({
      owner: 'core.coding',
      action: 'slot.request',
      target: 'sidebar',
    }).ok,
    true,
  );

  const denied = gate.check({
    owner: 'core.coding',
    action: 'state.write',
    target: 'core.coding.tabs',
  });
  assert.equal(denied.ok, false);

  assert.throws(() => {
    gate.assert({
      owner: 'core.coding',
      action: 'state.write',
      target: 'core.coding.tabs',
    });
  });
  assert.equal(rejected.length, 1);
});

test('gate.check exempts only kernel owner', () => {
  const gate = createPermissionGateService();
  const res = gate.check({
    owner: GATE_CONSTS.KERNEL_OWNER,
    action: 'process.spawn',
    target: 'python',
  });
  assert.equal(res.ok, true);
});
