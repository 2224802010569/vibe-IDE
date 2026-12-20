import {
  COMMANDS,
  STORAGE_KEYS,
  UI_IDS,
  type CodingUiDescriptor,
} from '../obj';

export const CODING_UI_DESCRIPTORS: readonly CodingUiDescriptor[] = [
  {
    id: UI_IDS.DESCRIPTORS.FILE_TREE,
    type: UI_IDS.COMPONENTS.FILE_TREE,
    slot: UI_IDS.SLOTS.SIDEBAR,
    props: {
      title: UI_IDS.TITLES.EXPLORER,
    },
    bind: {
      expanded: STORAGE_KEYS.EXPANDED,
    },
    onAction: {
      openFile: { command: COMMANDS.BUFFER_OPEN_TAB },
      toggleDir: { command: COMMANDS.TREE_TOGGLE_EXPAND },
      listChildren: { command: COMMANDS.TREE_LIST },
    },
  },
  {
    id: UI_IDS.DESCRIPTORS.CODE_EDITOR,
    type: UI_IDS.COMPONENTS.CODE_EDITOR,
    slot: UI_IDS.SLOTS.MAIN,
    bind: {
      tabs: STORAGE_KEYS.TABS,
    },
    onAction: {
      saveFile: { command: COMMANDS.FILE_WRITE },
      closeTab: { command: COMMANDS.BUFFER_CLOSE_TAB },
    },
  },
];
