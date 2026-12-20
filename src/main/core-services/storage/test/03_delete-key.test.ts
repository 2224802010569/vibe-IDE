import { createStorageService } from '../index';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '03_delete-key.test.ts',
  name: 'delete removes key from cache and SQLite after flush',
  run: ({ baseDir, storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });

    storage.set({ scope, key: 'core.temp', value: 'abc' });
    storage.flushScope({ scope });

    const removed = storage.delete({ scope, key: 'core.temp' });
    assert.equal(removed, true);
    assert.equal(storage.get({ scope, key: 'core.temp' }), undefined);

    const removedAgain = storage.delete({ scope, key: 'core.temp' });
    assert.equal(removedAgain, false);

    storage.closeScope({ scope });

    const reopened = createStorageService({ baseDir });
    reopened.openScope({ scope });
    assert.equal(reopened.get({ scope, key: 'core.temp' }), undefined);
    reopened.closeAll();

    log('verified key deletion persisted across reopen', { removed });
  },
});
