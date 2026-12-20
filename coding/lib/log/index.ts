import { formatLogLine } from './format';
import { isFrozen } from './freeze';
import { buildScope, type ScopeInput } from './scope';
import { writeToTerminal } from './sink';

export type { ScopeInput, ScopePrefixes, LogScope } from './scope';

export type Logger = (summary: string, data?: unknown) => void;

export function createLogger(input: ScopeInput): Logger {
  const scope = buildScope(input);
  return (summary: string, data?: unknown): void => {
    if (isFrozen(scope.prefixes)) {
      return;
    }
    const line = formatLogLine({
      task: scope.task,
      module: scope.module,
      file: scope.file,
      summary,
      data,
    });
    writeToTerminal(line);
  };
}
