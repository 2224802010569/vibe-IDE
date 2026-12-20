import type { ScopePrefixes } from './scope';

// Add one prefix per line to mute logs: 'module', 'module.task', or 'module.task.file'
export const FROZEN_PREFIXES: readonly string[] = [];

const FROZEN_SET = new Set<string>(FROZEN_PREFIXES);

export function isFrozen(prefixes: ScopePrefixes): boolean {
  return (
    FROZEN_SET.has(prefixes[0]) ||
    FROZEN_SET.has(prefixes[1]) ||
    FROZEN_SET.has(prefixes[2])
  );
}
