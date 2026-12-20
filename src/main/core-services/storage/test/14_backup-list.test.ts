import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '14_backup-list.test.ts',
  name: 'listBackups returns metadata with timestamp, scopeKey, and sizeBytes',
  run: ({ storage, log }) => {
    const scope = { kind: 'workspace', workspaceId: 'ws-bk' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.step', value: 1 });
    const first = storage.createBackup({ scope });
    storage.set({ scope, key: 'core.step', value: 2 });
    const second = storage.createBackup({ scope });

    const list = storage.listBackups({ scope });
    assert.equal(list.length, 2);
    assert.ok(list.every((b) => b.scopeKey === 'workspace:ws-bk'));
    assert.ok(list.every((b) => b.sizeBytes > 0 && b.createdAt > 0));
    log('verified backup list metadata', {
      ids: [first.id, second.id],
      count: list.length,
    });
  },
});
