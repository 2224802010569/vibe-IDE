export function normalizeRelativePath(rawPath: string): string {
  const replaced = rawPath.replaceAll('\\', '/').trim();
  const stripped = replaced.replace(/^\/+/, '').replace(/\/+$/, '');
  if (stripped === '' || stripped === '.') {
    return '';
  }
  const segments: string[] = [];
  for (const part of stripped.split('/')) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      throw new Error(`Path traversal is not allowed: "${rawPath}"`);
    }
    segments.push(part);
  }
  return segments.join('/');
}

export function getParentRelativePath(relPath: string): string {
  const normalized = normalizeRelativePath(relPath);
  const idx = normalized.lastIndexOf('/');
  return idx === -1 ? '' : normalized.slice(0, idx);
}

export function getBaseName(relPath: string): string {
  const normalized = normalizeRelativePath(relPath);
  if (normalized === '') {
    return '';
  }
  const idx = normalized.lastIndexOf('/');
  return idx === -1 ? normalized : normalized.slice(idx + 1);
}

export function joinRelativePath(params: {
  readonly parent: string;
  readonly name: string;
}): string {
  const cleanParent = normalizeRelativePath(params.parent);
  const cleanName = normalizeRelativePath(params.name);
  if (cleanParent === '') {
    return cleanName;
  }
  if (cleanName === '') {
    return cleanParent;
  }
  return `${cleanParent}/${cleanName}`;
}
