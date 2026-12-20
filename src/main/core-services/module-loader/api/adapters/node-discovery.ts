import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type {
  HostedModuleEntry,
  ModuleManifest,
} from '../../../../../../shared/contract';
import { createLogger } from '../../../../../../shared/log';
import { LOADER_CONSTS } from '../../obj/const';
import type { DiscoveredModule } from '../../obj/entity';
import { parseModuleManifest } from '../gate';
import type { ModuleDiscoveryPort } from '../ports';

const log = createLogger({
  task: 'discover',
  module: 'module-loader',
  file: 'node-discovery',
});

function readManifestAt(dirPath: string): DiscoveredModule | null {
  const manifestPath = path.join(dirPath, LOADER_CONSTS.MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) {
    return null;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as unknown;
    const parsed = parseModuleManifest(raw);
    if (!parsed.ok) {
      log('invalid module manifest', { manifestPath, reason: parsed.reason });
      return null;
    }
    return { manifest: parsed.manifest, dirPath };
  } catch (error) {
    log('failed reading manifest', {
      manifestPath,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export function createNodeModuleDiscovery(options?: {
  readonly builtInEntries?: ReadonlyMap<string, HostedModuleEntry>;
}): ModuleDiscoveryPort {
  return {
    discover(roots) {
      const found: DiscoveredModule[] = [];
      const seenIds = new Set<string>();

      for (const root of roots) {
        if (!fs.existsSync(root)) {
          continue;
        }
        const entries = fs.readdirSync(root, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isDirectory()) {
            continue;
          }
          const dirPath = path.join(root, entry.name);
          const mod = readManifestAt(dirPath);
          if (!mod || seenIds.has(mod.manifest.id)) {
            continue;
          }
          seenIds.add(mod.manifest.id);
          found.push(mod);
        }
      }

      return found;
    },

    async loadEntry({
      dirPath,
      manifest,
    }: {
      readonly dirPath: string;
      readonly manifest: ModuleManifest;
    }): Promise<HostedModuleEntry | undefined> {
      const builtIn = options?.builtInEntries?.get(manifest.id);
      if (builtIn) {
        return builtIn;
      }
      if (!manifest.entry) {
        return undefined;
      }
      const absEntry = path.resolve(dirPath, manifest.entry);
      if (!fs.existsSync(absEntry)) {
        return undefined;
      }
      const mod = (await import(
        /* @vite-ignore */ pathToFileURL(absEntry).href
      )) as {
        readonly default?: HostedModuleEntry;
        readonly activate?: HostedModuleEntry;
      };
      return mod.activate ?? mod.default;
    },
  };
}
