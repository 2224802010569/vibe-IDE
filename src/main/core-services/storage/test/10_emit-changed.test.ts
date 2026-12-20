import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '10_emit-changed.test.ts',
  name: 'emits storage.changed event on set, delete, batch, and purge',
  run: ({ storage, events, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });

    storage.set({ scope, key: 'ext.a.x', value: 1 });
    storage.delete({ scope, key: 'ext.a.x' });
    storage.batch({
      scope,
      operations: [
        { type: 'set', key: 'ext.a.y', value: 2 },
        { type: 'set', key: 'ext.a.z', value: 3 },
      ],
    });
    storage.purgeNamespace({ scope, namespace: 'ext.a' });

    assert.deepEqual(
      events.map((e) => e.reason),
      ['set', 'delete', 'batch', 'purge'],
    );
    assert.equal(events[0]?.type, 'storage.changed');
    log('verified storage.changed events', {
      reasons: events.map((e) => e.reason),
    });
  },
});
