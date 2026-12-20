import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '09_purge-namespace.test.ts',
  name: 'purgeNamespace removes all keys belonging to uninstalled extension',
  run: ({ storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });

    storage.set({ scope, key: 'ext.timer.duration', value: 25 });
    storage.set({ scope, key: 'ext.timer.sound', value: true });
    storage.set({ scope, key: 'ext.notes.count', value: 3 });

    const removed = storage.purgeNamespace({
      scope,
      namespace: 'ext.timer',
    });
    assert.deepEqual([...removed].sort(), [
      'ext.timer.duration',
      'ext.timer.sound',
    ]);
    assert.equal(storage.get({ scope, key: 'ext.timer.duration' }), undefined);
    assert.equal(storage.get({ scope, key: 'ext.notes.count' }), 3);
    log('verified namespace purge', { removed });
  },
});
