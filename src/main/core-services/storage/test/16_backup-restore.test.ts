import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '16_backup-restore.test.ts',
  name: 'restoreBackup closes scope, replaces DB, reopens, and emits restore event',
  run: ({ storage, events, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.version', value: 'v1' });
    const backup = storage.createBackup({ scope });

    storage.set({ scope, key: 'core.version', value: 'v2' });
    assert.equal(storage.get({ scope, key: 'core.version' }), 'v2');

    storage.restoreBackup({ scope, backupId: backup.id });
    assert.equal(storage.get({ scope, key: 'core.version' }), 'v1');
    assert.equal(events.at(-1)?.reason, 'restore');
    log('verified backup restore and restore event', {
      restoredValue: 'v1',
      lastEvent: events.at(-1)?.reason,
    });
  },
});
