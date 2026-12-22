import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { mergeProfiles } from "../profiles.js";
import { Installer } from "../installer.js";
import { getPackageRoot } from "../utils.js";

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

describe("registry", () => {
  let homeDir: string;
  let originalHome: string | undefined;
  const cleanup: string[] = [];

  beforeEach(() => {
    originalHome = process.env.SKILL_ISSUE_HOME;
    homeDir = makeTmpDir("skill-issue-home-");
    process.env.SKILL_ISSUE_HOME = homeDir;
    cleanup.push(homeDir);
  });

  afterEach(() => {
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

  it("should set a corrupt registry aside instead of overwriting it", async () => {
    // Arrange
    const registryFile = path.join(homeDir, "installations.json");
    fs.writeFileSync(registryFile, '{"installations": [{"path": "C:/a"},');
    const repo = makeTmpDir("skill-issue-repo-");
    cleanup.push(repo);
    const { registerInstallation } = await import("../registry.js");

    // Act
    registerInstallation(repo);

    // Assert
    const aside = fs.readdirSync(homeDir).filter((n) => n.startsWith("installations.json.corrupt-"));
    expect(aside).toHaveLength(1);
    expect(fs.readFileSync(path.join(homeDir, aside[0]), "utf-8")).toContain('"C:/a"');
  });

  it("should write the registry under SKILL_ISSUE_HOME when registering", async () => {
    // Arrange
    const repo = makeTmpDir("skill-issue-repo-");
    cleanup.push(repo);
    const { registerInstallation, readRegistry } = await import("../registry.js");

    // Act
    registerInstallation(repo);

    // Assert
    expect(fs.existsSync(path.join(homeDir, "installations.json"))).toBe(true);
    const entries = readRegistry();
    expect(entries.map((e) => e.path)).toContain(path.resolve(repo));
  });

  it("should create the registry dir when SKILL_ISSUE_HOME does not exist yet", async () => {
    // Arrange — point SKILL_ISSUE_HOME at a not-yet-created subdirectory.
    const freshHome = path.join(homeDir, "nested", "skill-issue");
    process.env.SKILL_ISSUE_HOME = freshHome;
    const repo = makeTmpDir("skill-issue-repo-");
    cleanup.push(repo);
    const { registerInstallation, readRegistry } = await import("../registry.js");

    // Act
    registerInstallation(repo);

    // Assert
    expect(fs.existsSync(path.join(freshHome, "installations.json"))).toBe(true);
    expect(readRegistry().map((e) => e.path)).toContain(path.resolve(repo));
  });

  it("should not create duplicate entries for the same path", async () => {
    // Arrange
    const repo = makeTmpDir("skill-issue-repo-");
    cleanup.push(repo);
    const { registerInstallation, readRegistry } = await import("../registry.js");

    // Act
    registerInstallation(repo);
    registerInstallation(repo);

    // Assert
    const matching = readRegistry().filter((e) => e.path === path.resolve(repo));
    expect(matching).toHaveLength(1);
  });

  it("should drop paths without a manifest when pruning", async () => {
    // Arrange
    const live = makeTmpDir("skill-issue-live-");
    const dead = makeTmpDir("skill-issue-dead-");
    cleanup.push(live);
    installTestingProfile(live);
    const { registerInstallation, pruneRegistry } = await import("../registry.js");
    registerInstallation(live);
    registerInstallation(dead);
    fs.rmSync(dead, { recursive: true, force: true });

    // Act
    const survivors = pruneRegistry();

    // Assert
    const paths = survivors.map((e) => e.path);
    expect(paths).toContain(path.resolve(live));
    expect(paths).not.toContain(path.resolve(dead));
  });
});
