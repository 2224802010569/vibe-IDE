import { createStorageService } from '../index';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '06_open-scope.test.ts',
  name: 'openScope loads persisted SQLite entries into RAM cache',
  run: ({ baseDir, storage, log }) => {
    const scope = { kind: 'workspace', workspaceId: 'ws-open' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.layout', value: { sidebar: true } });
    storage.closeScope({ scope });

    const second = createStorageService({ baseDir });
    second.openScope({ scope });
    const loaded = second.get<{ sidebar: boolean }>({
      scope,
      key: 'core.layout',
    });
    assert.deepEqual(loaded, { sidebar: true });
    second.closeAll();

    log('verified openScope loads persisted data into cache', loaded);
  },
});
