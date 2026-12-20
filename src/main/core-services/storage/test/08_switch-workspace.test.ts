import { assert, runTestCase } from './test-helper';

void runTestCase({
  file: '08_switch-workspace.test.ts',
  name: 'switchWorkspace flushes and closes old workspace then opens new one',
  run: ({ storage, log }) => {
    storage.switchWorkspace({ workspaceId: 'ws-1' });
    storage.set({
      scope: { kind: 'workspace', workspaceId: 'ws-1' },
      key: 'core.openFile',
      value: 'a.ts',
    });

    storage.switchWorkspace({ workspaceId: 'ws-2' });
    assert.throws(() => {
      storage.set({
        scope: { kind: 'workspace', workspaceId: 'ws-1' },
        key: 'core.openFile',
        value: 'should-fail.ts',
      });
    });

    storage.set({
      scope: { kind: 'workspace', workspaceId: 'ws-2' },
      key: 'core.openFile',
      value: 'b.ts',
    });

    storage.switchWorkspace({ workspaceId: 'ws-1' });
    assert.equal(
      storage.get({
        scope: { kind: 'workspace', workspaceId: 'ws-1' },
        key: 'core.openFile',
      }),
      'a.ts',
    );
    log('verified workspace switch flushes old and opens new');
  },
});
