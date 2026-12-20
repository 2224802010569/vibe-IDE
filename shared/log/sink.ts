export function writeLogLine(line: string): void {
  try {
    console.info(line);
  } catch {
    // Swallow console errors so logging never breaks business logic
  }
}
