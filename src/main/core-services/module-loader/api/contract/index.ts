import type {
  DiscoveredModule,
  LoadedModuleRecord,
  RejectedModule,
  ResolveResult,
} from '../../obj/entity';

export type {
  DiscoveredModule,
  LoadedModuleRecord,
  RejectedModule,
  ResolveResult,
} from '../../obj/entity';

export interface ModuleLoaderService {
  discover(roots: readonly string[]): readonly DiscoveredModule[];
  resolve(discovered: readonly DiscoveredModule[]): ResolveResult;
  bootAll(roots: readonly string[]): Promise<{
    readonly started: readonly LoadedModuleRecord[];
    readonly rejected: readonly RejectedModule[];
  }>;
  startModule(mod: DiscoveredModule): Promise<LoadedModuleRecord>;
  stopModule(moduleId: string): Promise<boolean>;
  stopAll(): Promise<void>;
  listLoaded(): readonly LoadedModuleRecord[];
  getService<T = unknown>(provideId: string): T | undefined;
}
