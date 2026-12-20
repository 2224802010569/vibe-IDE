import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveModuleDependencies } from '../index';
import type { DiscoveredModule } from '../obj/entity';

function makeMod(
  overrides: Partial<DiscoveredModule['manifest']> & { readonly id: string },
): DiscoveredModule {
  return {
    dirPath: `/fake/${overrides.id}`,
    manifest: {
      id: overrides.id,
      version: overrides.version ?? '1.0.0',
      apiVersion: overrides.apiVersion ?? 1,
      runtime: overrides.runtime ?? 'main',
      provides: overrides.provides ?? [overrides.id],
      requires: overrides.requires ?? [],
      optional: overrides.optional,
      permissions: overrides.permissions,
      entry: overrides.entry,
    },
  };
}

test('module.resolve orders dependencies topologically and rejects missing requires', () => {
  const modA = makeMod({ id: 'ext.a', provides: ['cap.a'] });
  const modB = makeMod({ id: 'ext.b', requires: ['cap.a', 'core.storage'] });
  const modBad = makeMod({ id: 'ext.bad', requires: ['cap.missing'] });

  const result = resolveModuleDependencies({
    discovered: [modB, modA, modBad],
  });

  assert.deepEqual(
    result.ordered.map((m) => m.manifest.id),
    ['ext.a', 'ext.b'],
  );
  assert.deepEqual(
    result.rejected.map((r) => r.id),
    ['ext.bad'],
  );
});

test('module.resolve detects circular dependencies', () => {
  const modA = makeMod({
    id: 'ext.a',
    provides: ['cap.a'],
    requires: ['cap.b'],
  });
  const modB = makeMod({
    id: 'ext.b',
    provides: ['cap.b'],
    requires: ['cap.a'],
  });

  const result = resolveModuleDependencies({ discovered: [modA, modB] });
  assert.equal(result.ordered.length, 0);
  assert.equal(result.rejected.length, 2);
});
