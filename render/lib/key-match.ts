const KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/;
const NAMESPACE_PATTERN = /^(ext\.[a-zA-Z0-9_-]+|core\.[a-zA-Z0-9_-]+)$/;

export function isValidKeyFormat(key: string): boolean {
  return KEY_PATTERN.test(key);
}

export function isValidNamespaceFormat(namespace: string): boolean {
  return NAMESPACE_PATTERN.test(namespace);
}

export function matchesKeyOrPrefix(params: {
  readonly key: string;
  readonly target: string;
}): boolean {
  if (params.target === '*') {
    return true;
  }
  if (params.target.endsWith('.')) {
    return params.key.startsWith(params.target);
  }
  return (
    params.key === params.target || params.key.startsWith(`${params.target}.`)
  );
}
