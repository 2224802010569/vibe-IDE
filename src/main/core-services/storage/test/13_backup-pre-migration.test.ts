import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { resolveScopeDbPath } from '../rules';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '13_backup-pre-migration.test.ts',
  name: 'openScope creates pre-migration backup when existing DB has pending migrations',
  run: ({ baseDir, storage, log }) => {
    const scope = { kind: 'app' } as const;
    const dbPath = resolveScopeDbPath({ baseDir, scope });
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });

    // Create an existing legacy DB without schema_migrations table
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec('CREATE TABLE legacy_info (id INTEGER PRIMARY KEY);');
    legacyDb.close();

    storage.openScope({ scope });
    const backups = storage.listBackups({ scope });
    assert.equal(backups.length, 1);
    assert.equal(backups[0]?.reason, 'pre-migration');
    log('verified pre-migration backup created', {
      backupId: backups[0]?.id,
      reason: backups[0]?.reason,
    });
  },
});
