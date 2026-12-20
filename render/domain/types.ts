export interface UiActionBinding {
  readonly command: string;
  readonly args?: Record<string, unknown>;
}

export interface UiDescriptor {
  readonly id?: string;
  readonly type: string;
  readonly props?: Record<string, unknown>;
  readonly bind?: Record<string, string>;
  readonly onAction?: Record<string, UiActionBinding>;
  readonly children?: readonly UiDescriptor[];
  readonly slot?: string;
}

export interface ComponentSchema {
  readonly type: string;
  readonly allowChildren: boolean;
  readonly allowedProps: readonly string[];
  readonly requiredProps?: readonly string[];
}

export interface SlotSpec {
  readonly id: string;
  readonly capacity: number;
  readonly order: 'fifo' | 'priority';
}

export interface SlotRequest {
  readonly owner: string;
  readonly slotId: string;
  readonly descriptor: UiDescriptor;
  readonly priority?: number;
}

export interface SlotEntry {
  readonly owner: string;
  readonly descriptor: UiDescriptor;
  readonly priority: number;
}

export interface SlotAllocationResult {
  readonly granted: readonly SlotEntry[];
  readonly rejected: readonly {
    readonly owner: string;
    readonly reason: string;
  }[];
}

export interface UiTreeNode {
  readonly id: string;
  readonly owner: string;
  readonly type: string;
  readonly props: Record<string, unknown>;
  readonly onAction: Record<string, UiActionBinding>;
  readonly children: readonly UiTreeNode[];
  readonly isPlaceholder?: boolean;
}
