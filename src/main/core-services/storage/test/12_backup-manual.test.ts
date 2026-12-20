import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '12_backup-manual.test.ts',
  name: 'createBackup auto-flushes pending changes before creating snapshot',
  run: ({ storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });
    storage.set({ scope, key: 'core.unsaved', value: 'snapshot-me' });

    const meta = storage.createBackup({ scope, reason: 'manual' });
    assert.equal(fs.existsSync(meta.filePath), true);
    assert.equal(meta.reason, 'manual');

    const db = new DatabaseSync(meta.filePath, { readOnly: true });
    try {
      const row = db
        .prepare('SELECT value_json FROM kv_entries WHERE key = ?')
        .get('core.unsaved') as { value_json: string } | undefined;
      assert.equal(JSON.parse(row?.value_json ?? 'null'), 'snapshot-me');
      log('verified manual backup includes auto-flushed data', {
        id: meta.id,
        sizeBytes: meta.sizeBytes,
      });
    } finally {
      db.close();
    }
  },
});
