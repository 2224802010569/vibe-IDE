import type { CodingStatePort, UiStatePort } from '../api/ports';
import {
  STORAGE_KEYS,
  type CodingLimits,
  type CodingUiState,
  type TabInfo,
} from '../obj';

export class CodingUiStateStore implements UiStatePort {
  private readonly state: CodingStatePort;

  constructor(state: CodingStatePort) {
    this.state = state;
  }

  getExpanded(workspaceId: string): readonly string[] {
    return this.state.get<readonly string[]>({
      workspaceId,
      key: STORAGE_KEYS.EXPANDED,
      defaultValue: [],
    });
  }

  setExpanded(params: {
    readonly workspaceId: string;
    readonly expanded: readonly string[];
  }): void {
    this.state.set({
      workspaceId: params.workspaceId,
      key: STORAGE_KEYS.EXPANDED,
      value: params.expanded,
    });
  }

  getTabs(workspaceId: string): readonly TabInfo[] {
    return this.state.get<readonly TabInfo[]>({
      workspaceId,
      key: STORAGE_KEYS.TABS,
      defaultValue: [],
    });
  }

  setTabs(params: {
    readonly workspaceId: string;
    readonly tabs: readonly TabInfo[];
  }): void {
    this.state.set({
      workspaceId: params.workspaceId,
      key: STORAGE_KEYS.TABS,
      value: params.tabs,
    });
    this.state.flush?.(params.workspaceId);
  }

  getLimits(workspaceId: string): Partial<CodingLimits> {
    return this.state.get<Partial<CodingLimits>>({
      workspaceId,
      key: STORAGE_KEYS.LIMITS,
      defaultValue: {},
    });
  }

  getSnapshot(workspaceId: string): CodingUiState {
    return {
      expanded: this.getExpanded(workspaceId),
      tabs: this.getTabs(workspaceId),
    };
  }

  flush(workspaceId: string): void {
    this.state.flush?.(workspaceId);
  }

  switchWorkspace(workspaceId: string): void {
    this.state.switchWorkspace?.(workspaceId);
  }
}
