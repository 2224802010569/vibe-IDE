export const IPC_CHANNELS = {
  INVOKE: 'vibe:bridge.invoke',
  EVENT_PUSH: 'vibe:event.push',
} as const;

export const BRIDGE_CHANNEL_NAMES = [
  'storage.snapshot',
  'storage.list',
  'storage.batch',
  'scope.active',
  'registry.snapshot',
  'command.invoke',
  'event.subscribe',
  'event.unsubscribe',
  'event.push',
] as const;
