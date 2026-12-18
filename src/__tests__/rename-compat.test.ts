import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Installer } from "../installer.js";
import { mergeProfiles } from "../profiles.js";
import { getPackageRoot, skillIssueHome } from "../utils.js";
import { updateTarget } from "../commands/update.js";
import { readManifest } from "../manifest.js";
import type { SkillIssueManifest } from "../types.js";

const ROOT = getPackageRoot();
let dir: string;
let logSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "rename-compat-"));
  logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  logSpy.mockRestore();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
});

/** An install as the CLI wrote it before the rename: the old file names and the old hook command. */
function legacyInstall(): void {
  const merged = mergeProfiles(path.join(ROOT, "profiles"), ["testing"]);
  new Installer(merged, { target: dir, dryRun: false, force: false }).run("testing");
  const claude = path.join(dir, ".claude");
  const manifest = JSON.parse(fs.readFileSync(path.join(claude, "skill-issue-manifest.json"), "utf-8")) as SkillIssueManifest;
  manifest.source_version = "0.0.1";
  manifest.arcane_version = "0.0.1";
  fs.writeFileSync(path.join(claude, "arcane-manifest.json"), JSON.stringify(manifest));
  fs.rmSync(path.join(claude, "skill-issue-manifest.json"));
  fs.renameSync(path.join(claude, "skill-issue-hooks.json"), path.join(claude, "arcane-hooks.json"));
  const settings = path.join(claude, "settings.json");
  fs.writeFileSync(settings, fs.readFileSync(settings, "utf-8").replaceAll("skill-issue-hook.mjs", "arcane-hook.mjs"));
}

function guard(file: string): string {
  const result = spawnSync(process.execPath, [path.join(dir, ".claude", "hooks", file), "pre-tool"], {
    input: JSON.stringify({ cwd: dir, tool_name: "Bash", tool_input: { command: "git push --force origin main" } }),
    cwd: dir,
    encoding: "utf-8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  return JSON.parse(result.stdout).hookSpecificOutput.permissionDecision;
}

describe("an install made before the rename", () => {
  it("reads as an install", () => {
    legacyInstall();
    expect(readManifest(dir)?.profiles).toContain("testing");
  });

  it("moves to the new names on update, with no file left behind and the guard answering", async () => {
    legacyInstall();
    const result = await updateTarget(dir, {});
    expect(result.status).not.toBe("no-manifest");

    const claude = path.join(dir, ".claude");
    expect(fs.existsSync(path.join(claude, "skill-issue-manifest.json"))).toBe(true);
    expect(fs.existsSync(path.join(claude, "skill-issue-hooks.json"))).toBe(true);
    expect(fs.existsSync(path.join(claude, "arcane-manifest.json"))).toBe(false);
    expect(fs.existsSync(path.join(claude, "arcane-hooks.json"))).toBe(false);
    const settings = fs.readFileSync(path.join(claude, "settings.json"), "utf-8");
    expect(settings).toContain("skill-issue-hook.mjs");
    expect(settings).not.toContain("hooks/arcane-hook.mjs");
    expect(guard("skill-issue-hook.mjs")).toBe("deny");
  });

  it("moves the old output style to the trash and selects the new one", async () => {
    legacyInstall();
    const styles = path.join(dir, ".claude", "output-styles");
    fs.writeFileSync(path.join(styles, "arcane.md"), "old style");
    await updateTarget(dir, {});
    expect(fs.existsSync(path.join(styles, "arcane.md"))).toBe(false);
    expect(fs.existsSync(path.join(dir, ".claude", ".skill-issue-trash", "output-styles", "arcane.md"))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf-8")).outputStyle).toBe("skill-issue");
  });

  it("keeps the guard when a CLI that only knows the old hook name runs it", async () => {
    legacyInstall();
    expect(guard("arcane-hook.mjs")).toBe("deny");
    expect(guard("skill-issue-hook.mjs")).toBe("deny");
  });
});

describe("the dispatcher under its old name", () => {
  it("answers on its own, since a CLI before the rename copies it without the new file", () => {
    legacyInstall();
    fs.rmSync(path.join(dir, ".claude", "hooks", "skill-issue-hook.mjs"));
    expect(guard("arcane-hook.mjs")).toBe("deny");
  });
});

describe("the home directory and environment variables", () => {
  it("prefers SKILL_ISSUE_HOME over ARCANE_HOME", () => {
    vi.stubEnv("SKILL_ISSUE_HOME", path.join(dir, "new"));
    vi.stubEnv("ARCANE_HOME", path.join(dir, "old"));
    expect(skillIssueHome()).toBe(path.join(dir, "new"));
  });

  it("still honours ARCANE_HOME alone", () => {
    vi.stubEnv("SKILL_ISSUE_HOME", "");
    vi.stubEnv("ARCANE_HOME", path.join(dir, "old"));
    expect(skillIssueHome()).toBe(path.join(dir, "old"));
  });

  it("copies ~/.arcane to ~/.skill-issue once and leaves the old one alone", () => {
    vi.stubEnv("SKILL_ISSUE_HOME", "");
    vi.stubEnv("ARCANE_HOME", "");
    vi.spyOn(os, "homedir").mockReturnValue(dir);
    fs.mkdirSync(path.join(dir, ".arcane"));
    fs.writeFileSync(path.join(dir, ".arcane", "installations.json"), "[]");
    expect(skillIssueHome()).toBe(path.join(dir, ".skill-issue"));
    expect(fs.readFileSync(path.join(dir, ".skill-issue", "installations.json"), "utf-8")).toBe("[]");
    expect(fs.existsSync(path.join(dir, ".arcane", "installations.json"))).toBe(true);
  });

  it("never resolves to the user's real home while the suite runs", () => {
    expect(skillIssueHome().startsWith(os.tmpdir())).toBe(true);
  });
});
