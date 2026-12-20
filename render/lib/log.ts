export interface RendererLogInput {
  readonly task: string;
  readonly module: string;
  readonly file: string;
}

export type RendererLogger = (summary: string, data?: unknown) => void;

const FROZEN_PREFIXES: readonly string[] = [];
const FROZEN_SET = new Set<string>(FROZEN_PREFIXES);

function normalize(value: string): string {
  const trimmed = value.trim();
  return trimmed || 'unknown';
}

function safeSerialize(data: unknown): string {
  if (data === undefined) {
    return '';
  }
  if (typeof data === 'string') {
    return ` ${data}`;
  }
  const seen = new WeakSet<object>();
  return ` ${JSON.stringify(data, (_k, v: unknown) => {
    if (typeof v === 'bigint') {
      return v.toString();
    }
    if (v instanceof Error) {
      return { name: v.name, message: v.message };
    }
    if (typeof v === 'object' && v !== null) {
      if (seen.has(v)) {
        return '[Circular]';
      }
      seen.add(v);
    }
    return v;
  })}`;
}

export function createRendererLogger(input: RendererLogInput): RendererLogger {
  const task = normalize(input.task);
  const mod = normalize(input.module);
  const file = normalize(input.file);
  const prefixes = [mod, `${mod}.${task}`, `${mod}.${task}.${file}`];

  return (summary: string, data?: unknown): void => {
    if (
      FROZEN_SET.has(prefixes[0]) ||
      FROZEN_SET.has(prefixes[1]) ||
      FROZEN_SET.has(prefixes[2])
    ) {
      return;
    }
    try {
      const line = `[${task} - ${mod} - ${file}]: ${summary}${safeSerialize(data)}`;
      console.info(line);
    } catch {
      // Swallow terminal/console errors
    }
  };
}
