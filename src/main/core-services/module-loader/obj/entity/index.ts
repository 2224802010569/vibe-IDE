import type {
  HostedModuleHandle,
  ModuleManifest,
  RendererErrorCode,
} from '../../../../../../shared/contract';

export interface DiscoveredModule {
  readonly manifest: ModuleManifest;
  readonly dirPath: string;
}

export interface RejectedModule {
  readonly id: string;
  readonly dirPath: string;
  readonly code: RendererErrorCode;
  readonly reason: string;
}

export interface ResolveResult {
  readonly ordered: readonly DiscoveredModule[];
  readonly rejected: readonly RejectedModule[];
}

export interface LoadedModuleRecord {
  readonly manifest: ModuleManifest;
  readonly dirPath: string;
  readonly handle?: HostedModuleHandle;
}
