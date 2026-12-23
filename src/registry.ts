import fs from "node:fs";
import path from "node:path";
import { skillIssueHome, ensureDir, fileExists, readJsonSync, writeJsonSync } from "./utils.js";
import { manifestPath } from "./manifest.js";
import { RENDERED } from "./targets/rendered.js";

const REGISTRY_VERSION = 1 as const;

export interface RegistryEntry {
  path: string;
  registered_at: string;
}

interface Registry {
  version: typeof REGISTRY_VERSION;
  installations: RegistryEntry[];
}

// Re-exported so the existing importers keep working; utils.ts owns the definition.
export { skillIssueHome };

function registryPath(): string {
  return path.join(skillIssueHome(), "installations.json");
}

function readRegistryFile(): Registry {
  const p = registryPath();
  if (!fileExists(p)) {
    return { version: REGISTRY_VERSION, installations: [] };
  }
  try {
    const data = readJsonSync<Partial<Registry>>(p);
    return {
      version: REGISTRY_VERSION,
      installations: Array.isArray(data.installations) ? data.installations : [],
    };
  } catch {
    // Set aside before the next write replaces it with a one-entry list.
    const aside = `${p}.corrupt-${Date.now()}`;
    try {
      fs.renameSync(p, aside);
      console.warn(`skill-issue registry was not valid JSON; moved to ${aside}`);
    } catch {
      // Best-effort, like every registry write.
    }
    return { version: REGISTRY_VERSION, installations: [] };
  }
}

function writeRegistryFile(registry: Registry): void {
  try {
    ensureDir(skillIssueHome());
    writeJsonSync(registryPath(), registry);
  } catch {
    // Registry is best-effort; never fail a command because it can't be written.
  }
}

/** Returns the registered installation entries. */
export function readRegistry(): RegistryEntry[] {
  return readRegistryFile().installations;
}

/**
 * Record an skill-issue installation directory. Resolves to an absolute path and
 * deduplicates — no-op if the path is already registered. Best-effort: silently
 * ignores write failures.
 */
export function registerInstallation(target: string): void {
  const abs = path.resolve(target);
  const registry = readRegistryFile();

  if (registry.installations.some((e) => e.path === abs)) {
    return;
  }

  registry.installations.push({
    path: abs,
    registered_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  });
  writeRegistryFile(registry);
}

/**
 * Drop registered paths that no longer have an skill-issue manifest (deleted repos,
 * uninstalled skill-issue), persist the pruned list, and return the survivors.
 */
export function pruneRegistry(): RegistryEntry[] {
  const registry = readRegistryFile();
  const alive = registry.installations.filter(
    (e) => fileExists(manifestPath(e.path)) || RENDERED.some((agent) => fileExists(manifestPath(e.path, agent))),
  );

  if (alive.length !== registry.installations.length) {
    writeRegistryFile({ version: REGISTRY_VERSION, installations: alive });
  }

  return alive;
}
