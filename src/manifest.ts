import path from "node:path";
import type { SkillIssueManifest, MergedProfile } from "./types.js";
import { ensureDir, fileExists, readJsonSync, writeJsonSync, getPackageVersion } from "./utils.js";
import type { ContentHashes } from "./content-hash.js";
import { CLAUDE, configDir, type AgentTarget } from "./targets/index.js";
import { dropLegacy, existingName, LEGACY_NAMES, NAMES } from "./names.js";

export function manifestPath(target: string, agent: AgentTarget = CLAUDE): string {
  return existingName(configDir(target, agent), NAMES.manifest, LEGACY_NAMES.manifest);
}

export function writeManifestFile(target: string, manifest: SkillIssueManifest, agent: AgentTarget = CLAUDE): void {
  const dir = configDir(target, agent);
  ensureDir(dir);
  writeJsonSync(path.join(dir, NAMES.manifest), manifest);
  dropLegacy(dir, LEGACY_NAMES.manifest);
}

export function readManifest(target: string, agent: AgentTarget = CLAUDE): SkillIssueManifest | null {
  const p = manifestPath(target, agent);
  if (!fileExists(p)) return null;
  return readJsonSync<SkillIssueManifest>(p);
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
  const manifest: SkillIssueManifest = {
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
  writeManifestFile(target, manifest, opts.agent);
}

export function updateManifestFields(
  target: string,
  updates: Partial<SkillIssueManifest>,
  agent: AgentTarget = CLAUDE,
): void {
  const manifest = readManifest(target, agent);
  if (!manifest) return;
  Object.assign(manifest, updates);
  writeManifestFile(target, manifest, agent);
}
