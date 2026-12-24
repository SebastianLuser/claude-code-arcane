import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { build } from "tsup";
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

describe("registry written by several processes at once", () => {
  it("should keep every entry and set nothing aside", async () => {
    const dir = makeTmpDir("skill-issue-race-");
    await build({
      // Forward slashes: tsup reads an entry as a glob.
      entry: [path.join(REPO_ROOT, "src", "registry.ts").replace(/\\/g, "/")],
      outDir: dir,
      format: "esm",
      outExtension: () => ({ js: ".mjs" }),
      noExternal: [/.*/],
      banner: { js: "import{createRequire}from'node:module';const require=createRequire(import.meta.url);" },
      config: false,
      silent: true,
    });
    const script = path.join(dir, "hammer.mjs");
    fs.writeFileSync(
      script,
      `import { registerInstallation } from ${JSON.stringify(pathToFileURL(path.join(dir, "registry.mjs")).href)};
const [id, startAt] = process.argv.slice(2);
while (Date.now() < Number(startAt));
for (let i = 0; i < 20; i++) registerInstallation("/repo/" + id + "-" + i);
`,
    );
    const home = path.join(dir, "home");
    const startAt = String(Date.now() + 1_500);
    const codes = await Promise.all(
      [1, 2, 3, 4, 5, 6].map(
        (id) =>
          new Promise((resolve) =>
            spawn(process.execPath, [script, String(id), startAt], { env: { ...process.env, SKILL_ISSUE_HOME: home } }).on("close", resolve),
          ),
      ),
    );

    expect(codes).toEqual([0, 0, 0, 0, 0, 0]);
    const registry = JSON.parse(fs.readFileSync(path.join(home, "installations.json"), "utf-8"));
    expect(registry.installations).toHaveLength(120);
    expect(fs.readdirSync(home)).toEqual(["installations.json"]);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });
});
