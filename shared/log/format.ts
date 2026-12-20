export interface FormatInput {
  readonly task: string;
  readonly module: string;
  readonly file: string;
  readonly summary: unknown;
  readonly data?: unknown;
}

function createSafeReplacer(): (key: string, value: unknown) => unknown {
  const seen = new WeakSet<object>();
  return (_key: string, value: unknown): unknown => {
    if (typeof value === 'bigint') {
      return value.toString();
    }
    if (value instanceof Error) {
      return { name: value.name, message: value.message, stack: value.stack };
    }
    if (typeof value === 'object' && value !== null) {
      if (seen.has(value)) {
        return '[Circular]';
      }
      seen.add(value);
    }
    return value;
  };
}

function serializeData(data: unknown): string {
  if (data === undefined) {
    return '';
  }
  if (typeof data === 'string') {
    return ` ${data}`;
  }
  return ` ${JSON.stringify(data, createSafeReplacer())}`;
}

export function formatLogLine(input: FormatInput): string {
  const summary =
    typeof input.summary === 'string'
      ? input.summary
      : String(input.summary ?? 'unknown');
  const safeSummary = summary.trim() || 'unknown';
  const header = `[${input.task} - ${input.module} - ${input.file}]: ${safeSummary}`;
  return `${header}${serializeData(input.data)}`;
}
