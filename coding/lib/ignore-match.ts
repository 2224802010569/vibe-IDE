import { AGENT_DENY_PATTERNS, TREE_IGNORE_PATTERNS } from '../obj';

function matchPattern(params: {
  readonly name: string;
  readonly pattern: string;
}): boolean {
  if (params.pattern.startsWith('*.')) {
    return params.name.endsWith(params.pattern.slice(1));
  }
  if (params.pattern.endsWith('.*')) {
    return params.name.startsWith(params.pattern.slice(0, -1));
  }
  return params.name === params.pattern;
}

export function isIgnoredPath(params: {
  readonly relPath: string;
  readonly patterns?: readonly string[];
}): boolean {
  const patterns = params.patterns ?? TREE_IGNORE_PATTERNS;
  const parts = params.relPath.split('/').filter(Boolean);
  for (const part of parts) {
    if (patterns.some((pattern) => matchPattern({ name: part, pattern }))) {
      return true;
    }
  }
  return false;
}

export function isAgentDeniedPath(relPath: string): boolean {
  return isIgnoredPath({ relPath, patterns: AGENT_DENY_PATTERNS });
}
