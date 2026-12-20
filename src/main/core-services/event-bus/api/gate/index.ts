import { isEventNamespaceAllowed } from '../../domain';
import type { PublishParams } from '../../obj/entity';
import { EventBusError } from '../../obj/error';
import { PublishParamsSchema } from '../../obj/schema';
import type { EventBusPermissionPort } from '../ports';

export function assertPublishAllowed(params: {
  readonly input: PublishParams;
  readonly permission?: EventBusPermissionPort;
}): PublishParams {
  const parsed = PublishParamsSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new EventBusError({
      code: 'INVALID_SCHEMA',
      message: parsed.error.issues[0]?.message ?? 'Invalid event payload',
    });
  }

  const { owner, event } = parsed.data;
  if (!isEventNamespaceAllowed({ owner, eventType: event.type })) {
    throw new EventBusError({
      code: 'INVALID_NAMESPACE',
      message: `Owner "${owner}" cannot publish event "${event.type}"`,
    });
  }

  if (params.permission) {
    const check = params.permission.canPublish({
      owner,
      eventType: event.type,
    });
    if (!check.ok) {
      throw new EventBusError({
        code: 'PERMISSION_DENIED',
        message: check.reason,
      });
    }
  }

  return parsed.data;
}
