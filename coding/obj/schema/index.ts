import { COMMANDS } from '../const';

export interface SchemaValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

type FieldRule = 'string' | 'boolean' | 'actor' | 'kind' | 'eol';

interface CommandSchemaSpec {
  readonly required: readonly string[];
  readonly optional: Readonly<Record<string, FieldRule>>;
  readonly types: Readonly<Record<string, FieldRule>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matchesRule(params: {
  readonly value: unknown;
  readonly rule: FieldRule;
}): boolean {
  if (params.rule === 'string') {
    return typeof params.value === 'string';
  }
  if (params.rule === 'boolean') {
    return typeof params.value === 'boolean';
  }
  if (params.rule === 'kind') {
    return params.value === 'file' || params.value === 'dir';
  }
  if (params.rule === 'eol') {
    return params.value === '\n' || params.value === '\r\n';
  }
  if (!isRecord(params.value)) {
    return false;
  }
  return (
    params.value.kind === 'user' ||
    (params.value.kind === 'agent' && typeof params.value.agentId === 'string')
  );
}

export const COMMAND_SCHEMAS: Readonly<Record<string, CommandSchemaSpec>> = {
  [COMMANDS.TREE_LIST]: {
    required: [],
    optional: { dirPath: 'string', actor: 'actor' },
    types: { dirPath: 'string', actor: 'actor' },
  },
  [COMMANDS.TREE_TOGGLE_EXPAND]: {
    required: ['dirPath', 'expanded'],
    optional: { workspaceId: 'string' },
    types: { dirPath: 'string', expanded: 'boolean', workspaceId: 'string' },
  },
  [COMMANDS.TREE_CREATE]: {
    required: ['path', 'kind'],
    optional: { actor: 'actor' },
    types: { path: 'string', kind: 'kind', actor: 'actor' },
  },
  [COMMANDS.TREE_RENAME]: {
    required: ['fromPath', 'toPath'],
    optional: { overwrite: 'boolean', actor: 'actor' },
    types: {
      fromPath: 'string',
      toPath: 'string',
      overwrite: 'boolean',
      actor: 'actor',
    },
  },
  [COMMANDS.TREE_MOVE]: {
    required: ['fromPath', 'targetDirPath'],
    optional: { overwrite: 'boolean', actor: 'actor' },
    types: {
      fromPath: 'string',
      targetDirPath: 'string',
      overwrite: 'boolean',
      actor: 'actor',
    },
  },
  [COMMANDS.TREE_DELETE]: {
    required: ['path'],
    optional: { actor: 'actor' },
    types: { path: 'string', actor: 'actor' },
  },
  [COMMANDS.FILE_READ]: {
    required: ['path'],
    optional: { actor: 'actor' },
    types: { path: 'string', actor: 'actor' },
  },
  [COMMANDS.FILE_WRITE]: {
    required: ['path', 'content'],
    optional: { expectedVersion: 'string', eol: 'eol', actor: 'actor' },
    types: {
      path: 'string',
      content: 'string',
      expectedVersion: 'string',
      eol: 'eol',
      actor: 'actor',
    },
  },
  [COMMANDS.BUFFER_OPEN_TAB]: {
    required: ['path'],
    optional: { workspaceId: 'string' },
    types: { path: 'string', workspaceId: 'string' },
  },
  [COMMANDS.BUFFER_EDIT]: {
    required: ['path', 'content'],
    optional: {},
    types: { path: 'string', content: 'string' },
  },
  [COMMANDS.BUFFER_SAVE]: {
    required: ['path'],
    optional: { actor: 'actor' },
    types: { path: 'string', actor: 'actor' },
  },
  [COMMANDS.BUFFER_CLOSE_TAB]: {
    required: ['path'],
    optional: { force: 'boolean', workspaceId: 'string' },
    types: { path: 'string', force: 'boolean', workspaceId: 'string' },
  },
};

export function validateCommandPayload(params: {
  readonly command: string;
  readonly payload: unknown;
}): SchemaValidationResult {
  const spec = COMMAND_SCHEMAS[params.command];
  if (!spec) {
    return { ok: true, errors: [] };
  }
  if (!isRecord(params.payload)) {
    return {
      ok: false,
      errors: [`Payload for "${params.command}" must be an object`],
    };
  }
  const errors: string[] = [];
  for (const field of spec.required) {
    if (params.payload[field] === undefined) {
      errors.push(`Missing required field "${field}"`);
    }
  }
  for (const [field, rule] of Object.entries(spec.types)) {
    const val = params.payload[field];
    if (val !== undefined && !matchesRule({ value: val, rule })) {
      errors.push(`Invalid type for field "${field}" (expected ${rule})`);
    }
  }
  return { ok: errors.length === 0, errors };
}
