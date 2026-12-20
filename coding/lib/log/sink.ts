export function writeToTerminal(line: string): void {
  try {
    console.info(line);
  } catch {
    // Swallow terminal output errors so logging never breaks business logic
  }
}
