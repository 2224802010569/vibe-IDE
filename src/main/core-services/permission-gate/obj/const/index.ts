export const GATE_CONSTS = {
  KERNEL_OWNER: 'core.kernel',
  WILDCARD: '*',
} as const;

export const GATE_ACTIONS = [
  'state.read',
  'state.write',
  'slot.request',
  'command.invoke',
  'event.publish',
  'process.spawn',
] as const;
