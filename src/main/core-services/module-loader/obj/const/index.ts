export const LOADER_CONSTS = {
  MANIFEST_FILE: 'module.json',
  SUPPORTED_API_VERSION: 1,
  KERNEL_PROVIDES: [
    'core.storage',
    'core.eventBus',
    'core.commandRegistry',
    'core.permissionGate',
    'core.processHost',
    'core.moduleLoader',
    'core.ipcBridge',
  ] as const,
} as const;

export const MODULE_RUNTIMES = ['main', 'renderer', 'process'] as const;
