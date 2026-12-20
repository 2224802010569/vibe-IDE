export interface EventBusPermissionPort {
  canPublish(params: {
    readonly owner: string;
    readonly eventType: string;
  }): { readonly ok: true } | { readonly ok: false; readonly reason: string };
}
