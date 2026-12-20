import { DatabaseSync } from 'node:sqlite';
import { resolveScopeDbPath } from '../rules';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '07_flush-sqlite.test.ts',
  name: 'flushScope writes pending cache changes to SQLite in batch',
  run: ({ baseDir, storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.k1', value: 'v1' });
    storage.set({ scope, key: 'core.k2', value: 'v2' });
    storage.flushScope({ scope });

    const dbPath = resolveScopeDbPath({ baseDir, scope });
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const row = db
        .prepare('SELECT COUNT(*) AS cnt FROM kv_entries')
        .get() as { cnt: number };
      assert.equal(row.cnt, 2);
      log('verified SQLite row count after flush', row);
    } finally {
      db.close();
    }
  },
});
