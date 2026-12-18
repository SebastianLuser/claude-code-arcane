import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { mergeProfiles } from "../profiles.js";
import { Installer } from "../installer.js";
import { getPackageRoot } from "../utils.js";
import type { SkillIssueManifest } from "../types.js";

const REPO_ROOT = getPackageRoot();

function makeTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function installTestingProfile(tmpDir: string): void {
  const profilesDir = path.join(REPO_ROOT, "profiles");
  const merged = mergeProfiles(profilesDir, ["testing"]);
  const installer = new Installer(merged, { target: tmpDir, dryRun: false, force: false });
  installer.run("testing");
}

function downgradeManifest(tmpDir: string): void {
  const manifestPath = path.join(tmpDir, ".claude", "skill-issue-manifest.json");
  const manifest: SkillIssueManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  manifest.source_version = "0.0.1";
  manifest.arcane_version = "0.0.1";
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

describe("updateCommand (general orchestration)", () => {
  let homeDir: string;
  let originalHome: string | undefined;
  let originalCwd: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const cleanup: string[] = [];

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    originalHome = process.env.SKILL_ISSUE_HOME;
    originalCwd = process.cwd();
    homeDir = makeTmpDir("skill-issue-home-");
    process.env.SKILL_ISSUE_HOME = homeDir;
    cleanup.push(homeDir);
  });

  afterEach(() => {
    logSpy.mockRestore();
    process.chdir(originalCwd);
    if (originalHome === undefined) {
      delete process.env.SKILL_ISSUE_HOME;
    } else {
      process.env.SKILL_ISSUE_HOME = originalHome;
    }
    for (const dir of cleanup) {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      }
    }
    cleanup.length = 0;
  });

  it("should report no installations when registry is empty and cwd has none", async () => {
    // Arrange
    const empty = makeTmpDir("skill-issue-empty-");
    cleanup.push(empty);
    process.chdir(empty);

    // Act
    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({});

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("No skill-issue installations found");
  });

  it("should report a target that fails instead of counting it as unchanged", async () => {
    const good = makeTmpDir("skill-issue-good-");
    const broken = makeTmpDir("skill-issue-broken-");
    cleanup.push(good, broken);
    installTestingProfile(good);
    installTestingProfile(broken);
    fs.writeFileSync(path.join(broken, ".claude", "skill-issue-manifest.json"), "{ not json");

    const { registerInstallation } = await import("../registry.js");
    registerInstallation(good);
    registerInstallation(broken);
    const elsewhere = makeTmpDir("skill-issue-cwd-");
    cleanup.push(elsewhere);
    process.chdir(elsewhere);

    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({ dryRun: true });

    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("1 unchanged");
    expect(output).toContain("1 failed");
    expect(output).toContain(`failed: ${broken}`);
    expect(process.exitCode).toBe(1);
    process.exitCode = 0;
  });

  it("should process all registered targets in dry-run without applying", async () => {
    // Arrange
    const repoA = makeTmpDir("skill-issue-a-");
    const repoB = makeTmpDir("skill-issue-b-");
    cleanup.push(repoA, repoB);
    installTestingProfile(repoA);
    installTestingProfile(repoB);
    downgradeManifest(repoA);
    downgradeManifest(repoB);

    const { registerInstallation } = await import("../registry.js");
    registerInstallation(repoA);
    registerInstallation(repoB);

    const elsewhere = makeTmpDir("skill-issue-cwd-");
    cleanup.push(elsewhere);
    process.chdir(elsewhere);

    // Act
    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({ dryRun: true });

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain(repoA);
    expect(output).toContain(repoB);
    expect(output).toContain("2 installations processed");
    // Dry-run must not bump the manifest version.
    const manifestA = JSON.parse(
      fs.readFileSync(path.join(repoA, ".claude", "skill-issue-manifest.json"), "utf-8"),
    ) as SkillIssueManifest;
    expect(manifestA.source_version).toBe("0.0.1");
  });

  it("should seed the current repo into the registry when it has a manifest", async () => {
    // Arrange
    const repo = makeTmpDir("skill-issue-seed-");
    cleanup.push(repo);
    installTestingProfile(repo);
    process.chdir(repo);

    // Act
    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({ dryRun: true });

    // Assert
    const { readRegistry } = await import("../registry.js");
    expect(readRegistry().map((e) => e.path)).toContain(path.resolve(repo));
  });

  it("should update only the current repo with --here", async () => {
    // Arrange
    const here = makeTmpDir("skill-issue-here-");
    const other = makeTmpDir("skill-issue-other-");
    cleanup.push(here, other);
    installTestingProfile(here);
    installTestingProfile(other);
    const { registerInstallation } = await import("../registry.js");
    registerInstallation(other);
    process.chdir(here);

    // Act
    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({ here: true });

    // Assert — only the current repo is mentioned, not the other registered one.
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("up to date");
    expect(output).not.toContain(other);
  });
});
