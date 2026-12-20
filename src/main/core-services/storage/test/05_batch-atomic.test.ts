import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '05_batch-atomic.test.ts',
  name: 'batch applies all operations or rolls back completely on invalid key',
  run: ({ storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.a', value: 1 });

    assert.throws(() => {
      storage.batch({
        scope,
        operations: [
          { type: 'set', key: 'core.a', value: 2 },
          { type: 'set', key: 'bad key with spaces', value: 3 },
        ],
      });
    });

    assert.equal(storage.get({ scope, key: 'core.a' }), 1);

    storage.batch({
      scope,
      operations: [
        { type: 'set', key: 'core.b', value: 20 },
        { type: 'delete', key: 'core.a' },
      ],
    });

    assert.equal(storage.get({ scope, key: 'core.a' }), undefined);
    assert.equal(storage.get({ scope, key: 'core.b' }), 20);
    log('verified atomic batch rollback and commit');
  },
});
