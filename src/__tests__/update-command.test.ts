import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { mergeProfiles } from "../profiles.js";
import { Installer } from "../installer.js";
import { getPackageRoot, getPackageVersion } from "../utils.js";
import type { SkillIssueManifest } from "../types.js";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-update-test-"));
}

const REPO_ROOT = getPackageRoot();

function installTestingProfile(tmpDir: string) {
  const profilesDir = path.join(REPO_ROOT, "profiles");
  const merged = mergeProfiles(profilesDir, ["testing"]);

  const installer = new Installer(merged, {
    target: tmpDir,
    dryRun: false,
    force: false,
  });
  installer.run("testing");
  return merged;
}

describe("updateTarget", () => {
  let tmpDir: string;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  it("should report no installation found when no manifest exists", async () => {
    // Arrange
    tmpDir = makeTmpDir();

    // Act
    const { updateTarget } = await import("../commands/update.js");
    const result = await updateTarget(tmpDir, {});

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("No skill-issue installation found");
    expect(result.status).toBe("no-manifest");
  });

  it("should report already up to date when version matches", async () => {
    // Arrange
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);

    // Act
    const { updateTarget } = await import("../commands/update.js");
    const result = await updateTarget(tmpDir, {});

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("up to date");
    expect(result.status).toBe("up-to-date");
  });

  it("should be silent in quiet mode when up to date", async () => {
    // Arrange
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    logSpy.mockClear();

    // Act
    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { quiet: true });

    // Assert
    expect(logSpy).not.toHaveBeenCalled();
  });

  it("should detect changes when manifest version differs", async () => {
    // Arrange
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);

    const manifestPath = path.join(tmpDir, ".claude", "skill-issue-manifest.json");
    const manifest: SkillIssueManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    manifest.source_version = "0.0.1";
    manifest.arcane_version = "0.0.1";
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

    // Act
    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { dryRun: true });

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("0.0.1");
    expect(output).toContain(getPackageVersion());
  });

  // The no-changes path used to return before writing the manifest, so an
  // install whose content already matched the source kept the old version on
  // disk forever: every later run re-announced the same update and applied
  // nothing to it. These two pin the write and its dry-run guard.
  describe("no-changes path", () => {
    function stampOldVersion(dir: string): void {
      const manifestPath = path.join(dir, ".claude", "skill-issue-manifest.json");
      const manifest: SkillIssueManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      manifest.source_version = "0.0.1";
      manifest.arcane_version = "0.0.1";
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    }

    function readVersion(dir: string): string | undefined {
      const manifestPath = path.join(dir, ".claude", "skill-issue-manifest.json");
      const manifest: SkillIssueManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      return manifest.source_version;
    }

    // A fresh install has no content_hashes in its manifest, and resolveAction
    // reads a missing hash as "cannot tell, copy it again". So the empty plan
    // this path needs only exists after one real update has settled the
    // hashes. Stamping an old version on top of that is the exact state a
    // released install lands in.
    async function settleThenStampOld(dir: string): Promise<void> {
      const { updateTarget } = await import("../commands/update.js");
      installTestingProfile(dir);
      await updateTarget(dir, { source: "bundled", force: true, quiet: true });
      stampOldVersion(dir);
    }

    it("records the new version when the content already matches", async () => {
      // Arrange
      tmpDir = makeTmpDir();
      await settleThenStampOld(tmpDir);

      // Act
      const { updateTarget } = await import("../commands/update.js");
      const result = await updateTarget(tmpDir, { source: "bundled", quiet: true });

      // Assert
      expect(result.status).toBe("no-changes");
      expect(readVersion(tmpDir)).toBe(getPackageVersion());
    });

    it("stops announcing the update on the next run", async () => {
      // Arrange
      tmpDir = makeTmpDir();
      await settleThenStampOld(tmpDir);

      // Act
      const { updateTarget } = await import("../commands/update.js");
      await updateTarget(tmpDir, { source: "bundled", quiet: true });
      const second = await updateTarget(tmpDir, { source: "bundled", quiet: true });

      // Assert: this is the symptom the bug produced, so it is the assertion
      // that matters. Before the fix it stayed "no-changes" on every run.
      expect(second.status).toBe("up-to-date");
    });

    it("leaves the manifest alone on a dry run", async () => {
      // Arrange: the no-changes block sits above the dry-run return, so the
      // write needs its own guard. A preview that mutates is not a preview.
      tmpDir = makeTmpDir();
      await settleThenStampOld(tmpDir);

      // Act
      const { updateTarget } = await import("../commands/update.js");
      await updateTarget(tmpDir, { source: "bundled", quiet: true, dryRun: true });

      // Assert
      expect(readVersion(tmpDir)).toBe("0.0.1");
    });
  });

  it("should force update even when version matches", async () => {
    // Arrange — a locally customized skill is what --force exists to overwrite. Without
    // one there is genuinely nothing to apply, and the run correctly reports no-changes;
    // asserting "updated" on a pristine install only ever passed because a phantom
    // statusline.sh item kept the plan non-empty.
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);

    const skillsDir = path.join(tmpDir, ".claude", "skills");
    const customized = fs
      .readdirSync(skillsDir)
      .find((d) => fs.existsSync(path.join(skillsDir, d, "SKILL.md")));
    expect(customized, "fixture needs at least one installed skill").toBeTruthy();
    const skillMd = path.join(skillsDir, customized!, "SKILL.md");
    fs.writeFileSync(skillMd, "# Customized by user\n");

    // Act
    const { updateTarget } = await import("../commands/update.js");
    const result = await updateTarget(tmpDir, { force: true });

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("Updated to");
    expect(result.status).toBe("updated");
    expect(fs.readFileSync(skillMd, "utf-8")).not.toContain("Customized by user");
  });

  it("should detect locally modified skills and skip them", async () => {
    // Arrange
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);

    const manifestPath = path.join(tmpDir, ".claude", "skill-issue-manifest.json");
    const manifest: SkillIssueManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    manifest.source_version = "0.0.1";
    manifest.arcane_version = "0.0.1";
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

    const skillsDir = path.join(tmpDir, ".claude", "skills");
    const skillDirs = fs.readdirSync(skillsDir);
    if (skillDirs.length > 0) {
      const skillMd = path.join(skillsDir, skillDirs[0], "SKILL.md");
      if (fs.existsSync(skillMd)) {
        fs.writeFileSync(skillMd, "# Customized by user\n");
      }
    }

    // Act
    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { dryRun: true });

    // Assert
    const output = logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
    expect(output).toContain("customized");
  });

  it("should write content_hashes to manifest after install", async () => {
    // Arrange
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);

    // Act
    const manifestPath = path.join(tmpDir, ".claude", "skill-issue-manifest.json");
    const manifest: SkillIssueManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

    // Assert
    expect(manifest.content_hashes).toBeDefined();
    expect(manifest.content_hashes!.skills).toBeDefined();
    expect(manifest.content_hashes!.rules).toBeDefined();
    expect(Object.keys(manifest.content_hashes!.skills).length).toBeGreaterThan(0);
  });
});

describe("updateTarget permissions", () => {
  let tmpDir: string;

  afterEach(() => {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  function allowOf(dir: string): string[] {
    return JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf-8")).permissions.allow;
  }

  // Core allowed `Bash(gh *)` before 2.13 and update never touched permissions, so
  // every install made before then kept it after the narrowing shipped.
  it("narrows the old Bash(gh *) allow and keeps the user's own rules", async () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    const settingsPath = path.join(tmpDir, ".claude", "settings.json");
    const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
    settings.permissions.allow = [
      ...settings.permissions.allow.filter((r: string) => !r.startsWith("Bash(gh ")),
      "Bash(gh pr *)",
      "Bash(gh *)",
      "Bash(my-tool *)",
    ];
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { source: "bundled", quiet: true });

    const allow = allowOf(tmpDir);
    expect(allow).not.toContain("Bash(gh *)");
    expect(allow).toContain("Bash(gh issue *)");
    expect(allow).toContain("Bash(my-tool *)");
    expect(allow.filter((r) => r === "Bash(gh pr *)")).toHaveLength(1);
  });

  it("leaves permissions alone on a dry run", async () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    const settingsPath = path.join(tmpDir, ".claude", "settings.json");
    const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
    settings.permissions.allow.push("Bash(gh *)");
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { source: "bundled", quiet: true, dryRun: true });

    expect(allowOf(tmpDir)).toContain("Bash(gh *)");
  });
});

// Skill scripts print non-ASCII; on Windows a piped stdout is cp1252 and they died
// with UnicodeEncodeError. settings.json env PYTHONUTF8=1 reaches every Python
// that Claude Code starts.
describe("settings env PYTHONUTF8", () => {
  let tmpDir: string;

  afterEach(() => {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  function readSettings(dir: string) {
    return JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf-8"));
  }

  function editSettings(dir: string, edit: (s: Record<string, any>) => void) {
    const file = path.join(dir, ".claude", "settings.json");
    const s = JSON.parse(fs.readFileSync(file, "utf-8"));
    edit(s);
    fs.writeFileSync(file, JSON.stringify(s, null, 2));
  }

  it("a fresh install sets it", () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    expect(readSettings(tmpDir).env).toEqual({ PYTHONUTF8: "1" });
  });

  it("update adds it to an install that has none, keeping other variables", async () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    editSettings(tmpDir, (s) => { s.env = { MY_VAR: "x" }; });

    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { source: "bundled", quiet: true });

    expect(readSettings(tmpDir).env).toEqual({ MY_VAR: "x", PYTHONUTF8: "1" });
  });

  it("counts an install whose only change was settings.json as updated", async () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    editSettings(tmpDir, (s) => { delete s.env; });
    // A different recorded version takes the full path, where no hashed file changes.
    const manifestFile = path.join(tmpDir, ".claude", "skill-issue-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf-8"));
    manifest.source_version = "0000000000aa";
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));

    const { updateTarget } = await import("../commands/update.js");
    const result = await updateTarget(tmpDir, { source: "bundled", quiet: true });

    expect(result.status).toBe("updated");
    expect(result.updated).toBeGreaterThan(0);
    expect(readSettings(tmpDir).env.PYTHONUTF8).toBe("1");
  });

  it("update keeps a value the user chose", async () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    editSettings(tmpDir, (s) => { s.env = { PYTHONUTF8: "0" }; });

    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { source: "bundled", quiet: true });

    expect(readSettings(tmpDir).env.PYTHONUTF8).toBe("0");
  });
});

// CLIs before profile dedup wrote manifests like core+statusline+core+audio.
describe("updateTarget manifest profiles", () => {
  let tmpDir: string;

  afterEach(() => {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  it("drops duplicated profiles, even when the content is already current", async () => {
    tmpDir = makeTmpDir();
    installTestingProfile(tmpDir);
    const file = path.join(tmpDir, ".claude", "skill-issue-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(file, "utf-8"));
    manifest.profiles = ["core", "testing", "core"];
    manifest.profile_command = "testing+testing";
    fs.writeFileSync(file, JSON.stringify(manifest, null, 2));

    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(tmpDir, { source: "bundled", quiet: true });

    const after = JSON.parse(fs.readFileSync(file, "utf-8"));
    expect(after.profiles).toEqual(["core", "testing"]);
    expect(after.profile_command).toBe("testing");
  });
});
