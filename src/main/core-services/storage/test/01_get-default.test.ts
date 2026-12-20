import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '01_get-default.test.ts',
  name: 'get returns default value when key is missing',
  run: ({ storage, log }) => {
    const scope = { kind: 'app' } as const;
    storage.openScope({ scope });

    const missing = storage.get({
      scope,
      key: 'core.theme',
      defaultValue: 'dark',
    });
    assert.equal(missing, 'dark');

    storage.set({ scope, key: 'core.theme', value: 'light' });
    const existing = storage.get({
      scope,
      key: 'core.theme',
      defaultValue: 'dark',
    });
    assert.equal(existing, 'light');
    log('verified default fallback and existing value read', {
      missing,
      existing,
    });
  },
});
