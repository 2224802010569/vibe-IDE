export type TreeNodeKind = 'dir' | 'file';

export interface TreeNode {
  readonly path: string;
  readonly name: string;
  readonly kind: TreeNodeKind;
  readonly sizeBytes?: number;
  readonly mtimeMs?: number;
}

export function sortTreeNodes(nodes: readonly TreeNode[]): readonly TreeNode[] {
  return [...nodes].sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'dir' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export function isDescendantOrSelf(params: {
  readonly sourcePath: string;
  readonly targetDirPath: string;
}): boolean {
  if (params.sourcePath === '') {
    return true;
  }
  if (params.targetDirPath === params.sourcePath) {
    return true;
  }
  return params.targetDirPath.startsWith(`${params.sourcePath}/`);
}

export function canMoveNode(params: {
  readonly sourcePath: string;
  readonly targetDirPath: string;
}): { readonly ok: boolean; readonly reason?: string } {
  if (params.sourcePath === '') {
    return { ok: false, reason: 'Cannot move workspace root' };
  }
  if (isDescendantOrSelf(params)) {
    return {
      ok: false,
      reason: 'Cannot move a folder into itself or its descendant',
    };
  }
  return { ok: true };
}
