import semver from 'semver';
import { LOADER_CONSTS } from '../obj/const';
import type {
  DiscoveredModule,
  RejectedModule,
  ResolveResult,
} from '../obj/entity';

interface ParsedRequirement {
  readonly capability: string;
  readonly range?: string;
}

function parseRequirement(raw: string): ParsedRequirement {
  const atIdx = raw.lastIndexOf('@');
  if (atIdx <= 0) {
    return { capability: raw };
  }
  return {
    capability: raw.slice(0, atIdx),
    range: raw.slice(atIdx + 1),
  };
}

function buildProviderMap(params: {
  readonly modules: readonly DiscoveredModule[];
  readonly kernelProvides: readonly string[];
}): Map<string, { readonly ownerId: string; readonly version: string }> {
  const map = new Map<
    string,
    { readonly ownerId: string; readonly version: string }
  >();
  for (const cap of params.kernelProvides) {
    map.set(cap, { ownerId: 'core.kernel', version: '1.0.0' });
  }
  for (const mod of params.modules) {
    for (const cap of mod.manifest.provides) {
      map.set(cap, { ownerId: mod.manifest.id, version: mod.manifest.version });
    }
  }
  return map;
}

function isCapabilitySatisfied(params: {
  readonly requirement: string;
  readonly providers: ReadonlyMap<
    string,
    { readonly ownerId: string; readonly version: string }
  >;
}):
  | { readonly ok: true; readonly ownerId: string }
  | { readonly ok: false; readonly reason: string } {
  const parsed = parseRequirement(params.requirement);
  const provider = params.providers.get(parsed.capability);
  if (!provider) {
    return {
      ok: false,
      reason: `Missing required capability "${parsed.capability}"`,
    };
  }
  if (
    parsed.range &&
    semver.valid(provider.version) &&
    !semver.satisfies(provider.version, parsed.range)
  ) {
    return {
      ok: false,
      reason: `Capability "${parsed.capability}" version ${provider.version} does not satisfy ${parsed.range}`,
    };
  }
  return { ok: true, ownerId: provider.ownerId };
}

function collectDependencies(params: {
  readonly mod: DiscoveredModule;
  readonly providers: ReadonlyMap<
    string,
    { readonly ownerId: string; readonly version: string }
  >;
}):
  | { readonly ok: true; readonly deps: readonly string[] }
  | { readonly ok: false; readonly reason: string } {
  if (params.mod.manifest.apiVersion !== LOADER_CONSTS.SUPPORTED_API_VERSION) {
    return {
      ok: false,
      reason: `Unsupported apiVersion ${params.mod.manifest.apiVersion}`,
    };
  }
  if (!semver.valid(params.mod.manifest.version)) {
    return {
      ok: false,
      reason: `Invalid semver version "${params.mod.manifest.version}"`,
    };
  }

  const deps: string[] = [];
  for (const req of params.mod.manifest.requires) {
    const check = isCapabilitySatisfied({
      requirement: req,
      providers: params.providers,
    });
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    if (
      check.ownerId !== 'core.kernel' &&
      check.ownerId !== params.mod.manifest.id
    ) {
      deps.push(check.ownerId);
    }
  }
  return { ok: true, deps };
}

export function resolveModuleDependencies(params: {
  readonly discovered: readonly DiscoveredModule[];
  readonly kernelProvides?: readonly string[];
}): ResolveResult {
  const kernelProvides = params.kernelProvides ?? LOADER_CONSTS.KERNEL_PROVIDES;
  const rejected: RejectedModule[] = [];
  let candidates = [...params.discovered];

  // Iteratively prune modules with missing/invalid requirements
  let changed = true;
  const depGraph = new Map<string, readonly string[]>();

  while (changed) {
    changed = false;
    const providers = buildProviderMap({ modules: candidates, kernelProvides });
    const nextCandidates: DiscoveredModule[] = [];
    depGraph.clear();

    for (const mod of candidates) {
      const res = collectDependencies({ mod, providers });
      if (!res.ok) {
        rejected.push({
          id: mod.manifest.id,
          dirPath: mod.dirPath,
          code: 'UNSUPPORTED_CAPABILITY',
          reason: res.reason,
        });
        changed = true;
        continue;
      }
      depGraph.set(mod.manifest.id, res.deps);
      nextCandidates.push(mod);
    }
    candidates = nextCandidates;
  }

  // Topological sort with cycle detection
  const byId = new Map(candidates.map((m) => [m.manifest.id, m]));
  const state = new Map<string, 'visiting' | 'visited'>();
  const ordered: DiscoveredModule[] = [];
  const cyclicIds = new Set<string>();

  const visit = (id: string, stack: string[]): boolean => {
    const mark = state.get(id);
    if (mark === 'visited') {
      return true;
    }
    if (mark === 'visiting') {
      for (const s of stack) {
        cyclicIds.add(s);
      }
      cyclicIds.add(id);
      return false;
    }
    state.set(id, 'visiting');
    for (const dep of depGraph.get(id) ?? []) {
      if (!visit(dep, [...stack, id])) {
        cyclicIds.add(id);
        return false;
      }
    }
    state.set(id, 'visited');
    const mod = byId.get(id);
    if (mod) {
      ordered.push(mod);
    }
    return true;
  };

  for (const mod of candidates) {
    if (!state.has(mod.manifest.id)) {
      visit(mod.manifest.id, []);
    }
  }

  for (const id of cyclicIds) {
    const mod = byId.get(id);
    if (mod) {
      rejected.push({
        id: mod.manifest.id,
        dirPath: mod.dirPath,
        code: 'INVALID_SCHEMA',
        reason: `Circular dependency detected involving "${id}"`,
      });
    }
  }

  const finalOrdered = ordered.filter((m) => !cyclicIds.has(m.manifest.id));
  return { ordered: finalOrdered, rejected };
}
