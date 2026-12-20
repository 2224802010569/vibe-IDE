import fs from 'node:fs';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '17_backup-prune.test.ts',
  name: 'pruneBackups deletes old backups exceeding maxCount retention',
  run: ({ storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });

    storage.set({ scope, key: 'core.n', value: 1 });
    const b1 = storage.createBackup({ scope });
    storage.set({ scope, key: 'core.n', value: 2 });
    const b2 = storage.createBackup({ scope });
    storage.set({ scope, key: 'core.n', value: 3 });
    const b3 = storage.createBackup({ scope });

    const pruned = storage.pruneBackups({
      scope,
      retention: { maxCount: 2 },
    });
    assert.equal(pruned.length, 1);

    const remaining = storage.listBackups({ scope });
    assert.equal(remaining.length, 2);
    assert.equal(fs.existsSync(pruned[0]!.filePath), false);
    log('verified backup pruning by maxCount', {
      created: [b1.id, b2.id, b3.id],
      prunedId: pruned[0]?.id,
      remainingCount: remaining.length,
    });
  },
});
