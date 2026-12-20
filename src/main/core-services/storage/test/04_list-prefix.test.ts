import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '04_list-prefix.test.ts',
  name: 'list returns sorted entries matching prefix',
  run: ({ storage, log }) => {
    const scope = { kind: 'workspace', workspaceId: 'ws-list' } as const;
    storage.openScope({ scope });

    storage.set({ scope, key: 'ext.git.branch', value: 'main' });
    storage.set({ scope, key: 'ext.git.autoFetch', value: true });
    storage.set({ scope, key: 'ext.timer.seconds', value: 60 });

    const gitEntries = storage.list({ scope, prefix: 'ext.git.' });
    assert.deepEqual(
      gitEntries.map((e) => e.key),
      ['ext.git.autoFetch', 'ext.git.branch'],
    );

    const allEntries = storage.list({ scope });
    assert.equal(allEntries.length, 3);
    log('verified prefix listing', { matched: gitEntries.length });
  },
});
