export interface ScopeInput {
  readonly task?: unknown;
  readonly module?: unknown;
  readonly file?: unknown;
}

export type ScopePrefixes = readonly [string, string, string];

export interface LogScope {
  readonly task: string;
  readonly module: string;
  readonly file: string;
  readonly prefixes: ScopePrefixes;
}

function normalizePart(value: unknown): string {
  const raw = typeof value === 'string' ? value : String(value ?? '');
  const trimmed = raw.trim();
  return trimmed || 'unknown';
}

export function buildScope(input: ScopeInput): LogScope {
  const task = normalizePart(input.task);
  const module = normalizePart(input.module);
  const file = normalizePart(input.file);
  const prefixes: ScopePrefixes = [
    module,
    `${module}.${task}`,
    `${module}.${task}.${file}`,
  ];
  return { task, module, file, prefixes };
}
