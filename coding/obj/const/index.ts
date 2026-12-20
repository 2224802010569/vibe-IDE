export const MODULE_ID = 'core.coding' as const;

export const EVENTS = {
  FS_CHANGED: 'core.coding.fs.changed',
} as const;

export const COMMANDS = {
  TREE_LIST: 'core.coding.tree.list',
  TREE_TOGGLE_EXPAND: 'core.coding.tree.toggleExpand',
  TREE_CREATE: 'core.coding.tree.create',
  TREE_RENAME: 'core.coding.tree.rename',
  TREE_MOVE: 'core.coding.tree.move',
  TREE_DELETE: 'core.coding.tree.delete',
  FILE_READ: 'core.coding.file.read',
  FILE_WRITE: 'core.coding.file.write',
  BUFFER_OPEN_TAB: 'core.coding.buffer.openTab',
  BUFFER_EDIT: 'core.coding.buffer.edit',
  BUFFER_SAVE: 'core.coding.buffer.save',
  BUFFER_CLOSE_TAB: 'core.coding.buffer.closeTab',
  AGENT_READ_FILE: 'core.coding.agent.readFile',
  AGENT_LIST_TREE: 'core.coding.agent.listTree',
  AGENT_WRITE_FILE: 'core.coding.agent.writeFile',
  AGENT_CREATE_NODE: 'core.coding.agent.createNode',
  AGENT_DELETE_NODE: 'core.coding.agent.deleteNode',
  CHECKPOINT_DIFF: 'core.coding.checkpoint.diff',
  CHECKPOINT_ACCEPT: 'core.coding.checkpoint.accept',
  CHECKPOINT_REVERT: 'core.coding.checkpoint.revert',
} as const;

export const STORAGE_KEYS = {
  EXPANDED: 'core.coding.expanded',
  TABS: 'core.coding.tabs',
  LIMITS: 'core.coding.limits',
} as const;

export const UI_IDS = {
  SLOTS: {
    SIDEBAR: 'sidebar',
    MAIN: 'main',
  },
  COMPONENTS: {
    FILE_TREE: 'fileTree',
    CODE_EDITOR: 'codeEditor',
  },
  DESCRIPTORS: {
    FILE_TREE: 'core.coding.sidebar.fileTree',
    CODE_EDITOR: 'core.coding.main.codeEditor',
  },
  TITLES: {
    EXPLORER: 'Explorer',
  },
} as const;

export const DEFAULT_LIMITS = {
  maxUserFileBytes: 5 * 1024 * 1024,
  maxAgentFileBytes: 1 * 1024 * 1024,
} as const;

export const WATCH_CONFIG = {
  DEBOUNCE_MS: 120,
  SELF_MUTATION_TTL_MS: 400,
} as const;

export const BINARY_SAMPLE_BYTES = 8192;

export const TREE_IGNORE_PATTERNS: readonly string[] = [
  '.git',
  'node_modules',
  '.vite',
  'dist',
  'out',
];

export const WATCH_IGNORE_PATTERNS: readonly string[] = [
  ...TREE_IGNORE_PATTERNS,
  '.*.tmp',
];

export const AGENT_DENY_PATTERNS: readonly string[] = [
  '.git',
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '.github',
];

export const DEFAULT_LANGUAGE = 'plaintext' as const;

export const EXTENSION_LANGUAGE_MAP: Readonly<Record<string, string>> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  md: 'markdown',
  html: 'html',
  css: 'css',
  scss: 'scss',
  py: 'python',
  rs: 'rust',
  go: 'go',
  yaml: 'yaml',
  yml: 'yaml',
  sql: 'sql',
  sh: 'shell',
};
