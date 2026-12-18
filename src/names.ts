import fs from "node:fs";
import path from "node:path";

/** What the CLI writes into a project and into the user's home. */
export const NAMES = {
  manifest: "skill-issue-manifest.json",
  hookList: "skill-issue-hooks.json",
  trash: ".skill-issue-trash",
  hookFile: "skill-issue-hook.mjs",
  homeDir: ".skill-issue",
} as const;

export const LEGACY_NAMES = {
  manifest: "arcane-manifest.json",
  hookList: "arcane-hooks.json",
  trash: ".arcane-trash",
  hookFile: "arcane-hook.mjs",
  homeDir: ".arcane",
} as const;

/** An environment variable by its new name, falling back to the one before the rename. */
export function envVar(name: "HOME" | "SOURCE"): string | undefined {
  return process.env[`SKILL_ISSUE_${name}`] || process.env[`ARCANE_${name}`] || undefined;
}

/** `dir/<current>`, or `dir/<legacy>` when only that one exists. */
export function existingName(dir: string, current: string, legacy: string): string {
  const next = path.join(dir, current);
  const old = path.join(dir, legacy);
  return !fs.existsSync(next) && fs.existsSync(old) ? old : next;
}

/** Removes the legacy file once the new one is written. */
export function dropLegacy(dir: string, legacy: string): void {
  fs.rmSync(path.join(dir, legacy), { force: true });
}
