import type { ModuleManifest } from '../../../../../../shared/contract';
import { ModuleManifestSchema } from '../../obj/schema';

export function parseModuleManifest(
  raw: unknown,
):
  | { readonly ok: true; readonly manifest: ModuleManifest }
  | { readonly ok: false; readonly reason: string } {
  const parsed = ModuleManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      reason: parsed.error.issues[0]?.message ?? 'Invalid module.json manifest',
    };
  }
  return { ok: true, manifest: parsed.data };
}
