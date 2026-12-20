import type {
  HostedModuleContext,
  HostedModuleHandle,
} from '../../../../shared/contract';
import { createHostedCodingPorts } from './index';
import { startCodingModule } from '../../../run';
import type { CheckpointPort } from '../../ports';

export function activate(context: HostedModuleContext): HostedModuleHandle {
  const checkpoint = context.getService<CheckpointPort>('core.checkpoint');
  const ports = createHostedCodingPorts({
    getRoot: context.getWorkspaceRoot,
    storage: context.storage,
    onEvent: (event) => {
      context.eventBus.publish({ ...event });
    },
    trashItem: context.trashItem,
    checkpoint,
  });

  const coding = startCodingModule({
    ports,
    workspaceId: context.getWorkspaceId(),
    commandRegistry: {
      register: ({ command, handler }) =>
        context.commandRegistry.register({ command, handler }),
    },
  });

  return {
    uiDescriptors: coding.uiDescriptors,
    services: {
      'core.coding.tree': coding.tree,
      'core.coding.file': coding.file,
      'core.coding.buffer': coding.buffer,
      'core.coding.agent': coding.agent,
    },
    dispose: () => {
      coding.dispose();
    },
  };
}
