export const DEFAULT_IGNORE_PATTERNS: readonly string[] = [
  '.git',
  'node_modules',
  '.vite',
  'dist',
  'out',
];

function matchPattern(params: {
  readonly name: string;
  readonly pattern: string;
}): boolean {
  if (params.pattern.startsWith('*.')) {
    return params.name.endsWith(params.pattern.slice(1));
  }
  return params.name === params.pattern;
}

export function isIgnoredPath(params: {
  readonly relPath: string;
  readonly patterns?: readonly string[];
}): boolean {
  const patterns = params.patterns ?? DEFAULT_IGNORE_PATTERNS;
  const parts = params.relPath.split('/').filter(Boolean);
  for (const part of parts) {
    if (patterns.some((pattern) => matchPattern({ name: part, pattern }))) {
      return true;
    }
  }
  return false;
}
