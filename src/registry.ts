import fs from "node:fs";
import path from "node:path";
import { skillIssueHome, ensureDir, fileExists, readJsonSync, writeJsonSync } from "./utils.js";
import { manifestPath } from "./manifest.js";
import { RENDERED } from "./targets/rendered.js";

const REGISTRY_VERSION = 1 as const;
const LOCK_WAIT_MS = 5_000;
const LOCK_STALE_MS = 10_000;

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

const sleep = (ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Run a read-and-write of the registry with no other process in between. Best-effort
 * like the registry itself: without the lock after `LOCK_WAIT_MS`, `change` still runs.
 */
function withRegistryLock<T>(change: () => T): T {
  const lock = `${registryPath()}.lock`;
  let held = false;
  for (const end = Date.now() + LOCK_WAIT_MS; !held && Date.now() < end; ) {
    try {
      ensureDir(skillIssueHome());
      fs.mkdirSync(lock);
      held = true;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      // Windows answers EPERM while the previous holder's folder is still being removed.
      if (code !== "EEXIST" && code !== "EPERM") break;
      try {
        // A process that died holding it must not block the next ones.
        if (Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS) fs.rmdirSync(lock);
      } catch {
        // Released in the meantime.
      }
      sleep(10);
    }
  }
  try {
    return change();
  } finally {
    if (held) fs.rmSync(lock, { recursive: true, force: true });
  }
}

/** Written beside and renamed over, so no reader ever sees half a file. */
function writeRegistryFile(registry: Registry): void {
  const tmp = `${registryPath()}.${process.pid}.tmp`;
  try {
    ensureDir(skillIssueHome());
    writeJsonSync(tmp, registry);
    for (let attempt = 1; ; attempt++) {
      try {
        fs.renameSync(tmp, registryPath());
        return;
      } catch (error) {
        // Windows refuses while a reader or an antivirus holds the file.
        if (attempt === 20) throw error;
        sleep(10);
      }
    }
  } catch {
    // Registry is best-effort; never fail a command because it can't be written.
    fs.rmSync(tmp, { force: true });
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
  withRegistryLock(() => {
    const registry = readRegistryFile();

    if (registry.installations.some((e) => e.path === abs)) {
      return;
    }

    registry.installations.push({
      path: abs,
      registered_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    });
    writeRegistryFile(registry);
  });
}

/**
 * Drop registered paths that no longer have an skill-issue manifest (deleted repos,
 * uninstalled skill-issue), persist the pruned list, and return the survivors.
 */
export function pruneRegistry(): RegistryEntry[] {
  return withRegistryLock(() => {
    const registry = readRegistryFile();
    const alive = registry.installations.filter(
      (e) => fileExists(manifestPath(e.path)) || RENDERED.some((agent) => fileExists(manifestPath(e.path, agent))),
    );

    if (alive.length !== registry.installations.length) {
      writeRegistryFile({ version: REGISTRY_VERSION, installations: alive });
    }

    return alive;
  });
}
