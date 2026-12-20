import assert from 'node:assert/strict';
import test from 'node:test';
import { createCommandRegistryService } from '../index';

test('registry.register, snapshot, invoke, and unregisterByOwner', async () => {
  const changed: unknown[] = [];
  const registry = createCommandRegistryService({
    eventSink: { emitChanged: (e) => changed.push(e) },
  });

  registry.register({
    kind: 'command',
    name: 'ext.demo.echo',
    owner: 'ext.demo',
    handler: (args) => args,
  });

  assert.equal(registry.snapshot({ kind: 'command' }).length, 1);
  const res = await registry.invoke({
    name: 'ext.demo.echo',
    args: { hello: 'world' },
  });
  assert.deepEqual(res, { hello: 'world' });

  const removed = registry.unregisterByOwner('ext.demo');
  assert.deepEqual(removed, ['ext.demo.echo']);
  assert.equal(registry.snapshot().length, 0);
  assert.equal(changed.length, 2);
});

test('registry prevents duplicate registrations', () => {
  const registry = createCommandRegistryService();
  registry.register({
    kind: 'slot',
    name: 'ext.demo.panel',
    owner: 'ext.demo',
  });

  assert.throws(() => {
    registry.register({
      kind: 'slot',
      name: 'ext.demo.panel',
      owner: 'ext.demo',
    });
  }, /already registered/);
});
