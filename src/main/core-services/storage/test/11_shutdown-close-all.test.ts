import { createStorageService } from '../index';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '11_shutdown-close-all.test.ts',
  name: 'closeAll flushes and closes all open scopes on shutdown',
  run: ({ baseDir, storage, log }) => {
    const appScope = { kind: 'app' } as const;
    const wsScope = { kind: 'workspace', workspaceId: 'ws-shut' } as const;

    storage.openScope({ scope: appScope });
    storage.openScope({ scope: wsScope });
    storage.set({ scope: appScope, key: 'core.ready', value: true });
    storage.set({ scope: wsScope, key: 'core.branch', value: 'dev' });

    storage.closeAll();

    const reopened = createStorageService({ baseDir });
    reopened.openScope({ scope: appScope });
    reopened.openScope({ scope: wsScope });
    assert.equal(reopened.get({ scope: appScope, key: 'core.ready' }), true);
    assert.equal(reopened.get({ scope: wsScope, key: 'core.branch' }), 'dev');
    reopened.closeAll();

    log('verified closeAll flushed and closed all scopes');
  },
});
