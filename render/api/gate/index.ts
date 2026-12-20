import {
  isKeyAllowed,
  validateDescriptorRules,
  type ComponentSchema,
  type DescriptorValidationResult,
  type UiDescriptor,
} from '../../domain';
import { isValidKeyFormat, isValidNamespaceFormat } from '../../lib/key-match';
import { RendererError, type RendererErrorCode } from '../contract';

export type GateAction =
  | 'state.read'
  | 'state.write'
  | 'slot.request'
  | 'command.invoke';

export type GateCheckResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly code: RendererErrorCode;
      readonly reason: string;
    };

export const BUILTIN_COMPONENT_CATALOG: ReadonlyMap<string, ComponentSchema> =
  new Map<string, ComponentSchema>([
    [
      'panel',
      {
        type: 'panel',
        allowChildren: true,
        allowedProps: ['title', 'layout'],
      },
    ],
    [
      'card',
      {
        type: 'card',
        allowChildren: true,
        allowedProps: ['title', 'subtitle'],
      },
    ],
    [
      'list',
      {
        type: 'list',
        allowChildren: false,
        allowedProps: ['items', 'emptyText'],
      },
    ],
    [
      'button',
      {
        type: 'button',
        allowChildren: false,
        allowedProps: ['label', 'disabled', 'variant'],
        requiredProps: ['label'],
      },
    ],
    [
      'text',
      {
        type: 'text',
        allowChildren: false,
        allowedProps: ['content', 'tone'],
      },
    ],
  ]);

export function validateDescriptor(params: {
  readonly owner: string;
  readonly descriptor: UiDescriptor;
  readonly catalog?: ReadonlyMap<string, ComponentSchema>;
}): DescriptorValidationResult {
  if (!isValidNamespaceFormat(params.owner)) {
    return {
      ok: false,
      errors: [`Invalid owner namespace: "${params.owner}"`],
    };
  }
  const catalog = params.catalog ?? BUILTIN_COMPONENT_CATALOG;
  return validateDescriptorRules({
    descriptor: params.descriptor,
    catalog,
  });
}

export function checkAccess(params: {
  readonly owner: string;
  readonly action: GateAction;
  readonly target: string;
  readonly permissions?: readonly string[];
}): GateCheckResult {
  if (!isValidNamespaceFormat(params.owner)) {
    return {
      ok: false,
      code: 'INVALID_NAMESPACE',
      reason: `Invalid owner namespace: "${params.owner}"`,
    };
  }

  if (params.action === 'state.read' || params.action === 'state.write') {
    if (!isValidKeyFormat(params.target)) {
      return {
        ok: false,
        code: 'INVALID_KEY',
        reason: `Invalid storage key: "${params.target}"`,
      };
    }
    const mode = params.action === 'state.read' ? 'read' : 'write';
    const allowed = isKeyAllowed({
      owner: params.owner,
      key: params.target,
      mode,
      permissions: params.permissions,
    });
    if (!allowed) {
      return {
        ok: false,
        code: 'PERMISSION_DENIED',
        reason: `Owner "${params.owner}" lacks ${params.action} for "${params.target}"`,
      };
    }
  }

  if (
    params.action === 'slot.request' &&
    params.permissions &&
    !params.permissions.includes(`slot.${params.target}`) &&
    !params.owner.startsWith('core.')
  ) {
    return {
      ok: false,
      code: 'PERMISSION_DENIED',
      reason: `Owner "${params.owner}" lacks slot.${params.target} permission`,
    };
  }

  return { ok: true };
}

export function assertAccess(params: {
  readonly owner: string;
  readonly action: GateAction;
  readonly target: string;
  readonly permissions?: readonly string[];
}): void {
  const result = checkAccess(params);
  if (!result.ok) {
    throw new RendererError({ code: result.code, message: result.reason });
  }
}
