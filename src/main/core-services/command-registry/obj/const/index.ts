export const REGISTRY_CONSTS = {
  MAX_ITEMS_PER_OWNER: 128,
  KERNEL_OWNER: 'core.kernel',
} as const;

export const REGISTRY_KINDS = [
  'component',
  'slot',
  'command',
  'event',
] as const;
