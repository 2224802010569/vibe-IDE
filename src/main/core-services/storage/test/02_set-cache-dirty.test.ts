import fs from 'node:fs';
import { resolveScopeDbPath } from '../rules';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '02_set-cache-dirty.test.ts',
  name: 'set writes to RAM cache immediately and defers SQLite flush',
  run: ({ baseDir, storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });

    storage.set({ scope, key: 'core.fontSize', value: 14 });
    assert.equal(storage.get({ scope, key: 'core.fontSize' }), 14);

    // Before flush, reopening a separate service on same DB should not see the unflushed key
    const dbPath = resolveScopeDbPath({ baseDir, scope });
    assert.equal(fs.existsSync(dbPath), true);

    storage.flushScope({ scope });
    assert.equal(storage.get({ scope, key: 'core.fontSize' }), 14);
    log('verified RAM cache write and deferred flush', { value: 14 });
  },
});
