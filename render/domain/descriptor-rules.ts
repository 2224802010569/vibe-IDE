import type { ComponentSchema, UiDescriptor } from './types';

export interface DescriptorValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

function validateProps(params: {
  readonly schema: ComponentSchema;
  readonly props?: Record<string, unknown>;
  readonly errors: string[];
}): void {
  const props = params.props ?? {};
  const allowed = new Set(params.schema.allowedProps);

  for (const key of Object.keys(props)) {
    if (!allowed.has(key)) {
      params.errors.push(
        `Unknown prop "${key}" for component "${params.schema.type}"`,
      );
    }
  }

  for (const req of params.schema.requiredProps ?? []) {
    if (props[req] === undefined) {
      params.errors.push(
        `Missing required prop "${req}" for component "${params.schema.type}"`,
      );
    }
  }
}

export function validateDescriptorRules(params: {
  readonly descriptor: UiDescriptor;
  readonly catalog: ReadonlyMap<string, ComponentSchema>;
}): DescriptorValidationResult {
  const errors: string[] = [];
  const schema = params.catalog.get(params.descriptor.type);

  if (!schema) {
    return {
      ok: false,
      errors: [`Unknown component type: "${params.descriptor.type}"`],
    };
  }

  validateProps({ schema, props: params.descriptor.props, errors });

  const children = params.descriptor.children ?? [];
  if (children.length > 0 && !schema.allowChildren) {
    errors.push(`Component "${schema.type}" does not allow children`);
  }

  for (const child of children) {
    const childResult = validateDescriptorRules({
      descriptor: child,
      catalog: params.catalog,
    });
    errors.push(...childResult.errors);
  }

  return { ok: errors.length === 0, errors };
}
