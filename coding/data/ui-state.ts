import type { CodingUiState, TabInfo } from '../api/contract';
import type { CodingStatePort } from '../api/ports';

const EXPANDED_KEY = 'core.coding.expanded';
const TABS_KEY = 'core.coding.tabs';

export class CodingUiStateStore {
  private readonly state: CodingStatePort;

  constructor(state: CodingStatePort) {
    this.state = state;
  }

  getExpanded(workspaceId: string): readonly string[] {
    return this.state.get<readonly string[]>({
      workspaceId,
      key: EXPANDED_KEY,
      defaultValue: [],
    });
  }

  setExpanded(params: {
    readonly workspaceId: string;
    readonly expanded: readonly string[];
  }): void {
    this.state.set({
      workspaceId: params.workspaceId,
      key: EXPANDED_KEY,
      value: params.expanded,
    });
  }

  getTabs(workspaceId: string): readonly TabInfo[] {
    return this.state.get<readonly TabInfo[]>({
      workspaceId,
      key: TABS_KEY,
      defaultValue: [],
    });
  }

  setTabs(params: {
    readonly workspaceId: string;
    readonly tabs: readonly TabInfo[];
  }): void {
    this.state.set({
      workspaceId: params.workspaceId,
      key: TABS_KEY,
      value: params.tabs,
    });
  }

  getSnapshot(workspaceId: string): CodingUiState {
    return {
      expanded: this.getExpanded(workspaceId),
      tabs: this.getTabs(workspaceId),
    };
  }
}
