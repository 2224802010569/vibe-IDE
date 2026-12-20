import assert from 'node:assert/strict';
import test from 'node:test';
import { createEventBusService, EVENT_BUS_CONSTS } from '../index';

test('bus.publish and bus.subscribe deliver matching filtered events', () => {
  const bus = createEventBusService();
  const received: unknown[] = [];

  const unsub = bus.subscribe({
    type: 'ext.demo.ping',
    filter: { owner: 'ext.demo', keyPrefix: 'ext.demo.' },
    handler: (event) => received.push(event),
  });

  bus.publish({
    owner: 'ext.demo',
    event: {
      type: 'ext.demo.ping',
      keys: ['ext.demo.state'],
    },
  });

  bus.publish({
    owner: 'ext.demo',
    event: {
      type: 'ext.demo.ping',
      keys: ['other.key'],
    },
  });

  unsub();
  bus.publish({
    owner: 'ext.demo',
    event: {
      type: 'ext.demo.ping',
      keys: ['ext.demo.state'],
    },
  });

  assert.equal(received.length, 1);
});

test('bus.publish rejects ext owner publishing outside its namespace', () => {
  const bus = createEventBusService();
  assert.throws(() => {
    bus.publish({
      owner: 'ext.alpha',
      event: { type: 'ext.beta.hijack' },
    });
  }, /INVALID_NAMESPACE|cannot publish/);
});

test('bus.bridgeStorage forwards storage.changed as kernel event', () => {
  const bus = createEventBusService();
  const events: unknown[] = [];
  bus.subscribe({
    type: 'storage.changed',
    handler: (e) => events.push(e),
  });

  bus.bridgeStorage({
    type: 'storage.changed',
    scope: { kind: 'app' },
    keys: ['core.coding.tabs'],
    reason: 'set',
    timestamp: Date.now(),
  });

  assert.equal(events.length, 1);
  assert.equal(
    (events[0] as { owner: string }).owner,
    EVENT_BUS_CONSTS.KERNEL_OWNER,
  );
});
