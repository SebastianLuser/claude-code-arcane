import path from "node:path";
import type { ArcaneManifest, MergedProfile } from "./types.js";
import { ensureDir, fileExists, readJsonSync, writeJsonSync, getPackageVersion } from "./utils.js";
import type { ContentHashes } from "./content-hash.js";
import { CLAUDE, configDir, type AgentTarget } from "./targets/index.js";

const MANIFEST_FILE = "arcane-manifest.json";

export function manifestPath(target: string, agent: AgentTarget = CLAUDE): string {
  return path.join(configDir(target, agent), MANIFEST_FILE);
}

export function readManifest(target: string, agent: AgentTarget = CLAUDE): ArcaneManifest | null {
  const p = manifestPath(target, agent);
  if (!fileExists(p)) return null;
  return readJsonSync<ArcaneManifest>(p);
}

export interface WriteManifestOptions {
  contentHashes?: ContentHashes;
  sourceType?: "bundled" | "github" | "cache";
  /** The content's own version: a commit SHA for github and cache sources. */
  sourceVersion?: string;
  worktree?: {
    is_worktree: boolean;
    main_worktree: string;
    shared_dirs: string[];
  };
  agent?: AgentTarget;
}

export function writeManifest(
  target: string,
  merged: MergedProfile,
  profileCommand: string,
  packageRoot: string,
  worktreeOrOpts?:
    | { is_worktree: boolean; main_worktree: string; shared_dirs: string[] }
    | WriteManifestOptions,
): void {
  let opts: WriteManifestOptions = {};

  if (worktreeOrOpts) {
    if ("is_worktree" in worktreeOrOpts) {
      opts = { worktree: worktreeOrOpts };
    } else {
      opts = worktreeOrOpts;
    }
  }

  const version = getPackageVersion();
  const manifest: ArcaneManifest = {
    arcane_version: version,
    cli: "npm",
    profile_command: profileCommand,
    profiles: merged.loaded,
    installed_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    total_skills: merged.skills.length,
    total_rules:
      merged.rules.universal.length + merged.rules.gamedev.length,
    installed_skills: merged.skills,
    installed_rules: [
      ...merged.rules.universal,
      ...merged.rules.gamedev,
    ],
    installed_agents: merged.agents,
    source: packageRoot,
    source_version: opts.sourceVersion ?? version,
  };
  if (opts.worktree) {
    manifest.worktree = opts.worktree;
  }
  if (opts.contentHashes) {
    manifest.content_hashes = opts.contentHashes;
  }
  if (opts.sourceType) {
    manifest.source_type = opts.sourceType;
  }
  if (opts.agent && opts.agent !== CLAUDE) {
    manifest.agent = opts.agent.id;
  }
  ensureDir(configDir(target, opts.agent));
  writeJsonSync(manifestPath(target, opts.agent), manifest);
}

export function updateManifestFields(
  target: string,
  updates: Partial<ArcaneManifest>,
  agent: AgentTarget = CLAUDE,
): void {
  const manifest = readManifest(target, agent);
  if (!manifest) return;
  Object.assign(manifest, updates);
  writeJsonSync(manifestPath(target, agent), manifest);
}
