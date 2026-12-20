import fs from 'node:fs';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '15_backup-verify.test.ts',
  name: 'verifyBackup passes for valid snapshot and fails when corrupted',
  run: ({ storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.ok', value: true });

    const meta = storage.createBackup({ scope });
    assert.equal(storage.verifyBackup({ scope, backupId: meta.id }), true);

    fs.writeFileSync(meta.filePath, 'corrupted-bytes', 'utf8');
    assert.equal(storage.verifyBackup({ scope, backupId: meta.id }), false);
    log('verified backup integrity check catches corruption', {
      backupId: meta.id,
    });
  },
});
