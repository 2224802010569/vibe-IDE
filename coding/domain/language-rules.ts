import { DEFAULT_LANGUAGE, EXTENSION_LANGUAGE_MAP } from '../obj';

export function detectLanguageByPath(relPath: string): string {
  const dotIdx = relPath.lastIndexOf('.');
  if (dotIdx === -1) {
    return DEFAULT_LANGUAGE;
  }
  const ext = relPath.slice(dotIdx + 1).toLowerCase();
  return EXTENSION_LANGUAGE_MAP[ext] ?? DEFAULT_LANGUAGE;
}
