export interface CodingUiDescriptor {
  readonly id: string;
  readonly type: string;
  readonly slot: string;
  readonly props?: Record<string, unknown>;
  readonly bind?: Record<string, string>;
  readonly onAction?: Record<
    string,
    { readonly command: string; readonly args?: Record<string, unknown> }
  >;
}

export const CODING_UI_DESCRIPTORS: readonly CodingUiDescriptor[] = [
  {
    id: 'core.coding.sidebar.fileTree',
    type: 'fileTree',
    slot: 'sidebar',
    props: {
      title: 'Explorer',
    },
    bind: {
      expanded: 'core.coding.expanded',
    },
    onAction: {
      openFile: { command: 'core.coding.file.read' },
      toggleDir: { command: 'core.coding.tree.toggleExpand' },
      listChildren: { command: 'core.coding.tree.list' },
    },
  },
  {
    id: 'core.coding.main.codeEditor',
    type: 'codeEditor',
    slot: 'main',
    bind: {
      tabs: 'core.coding.tabs',
    },
    onAction: {
      saveFile: { command: 'core.coding.file.write' },
      closeTab: { command: 'core.coding.buffer.closeTab' },
    },
  },
];
