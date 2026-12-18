import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import * as tar from "tar";
import { mergeProfiles } from "../profiles.js";
import { Installer } from "../installer.js";
import { copyDirSync, getPackageRoot, getPackageVersion } from "../utils.js";
import { getCachePath, isCached, storeInCache } from "../cache.js";
import { versionRef } from "../content-source.js";
import { diagnose } from "../commands/doctor.js";
import type { SkillIssueManifest } from "../types.js";

/**
 * `update --to` is the way back from an update that went wrong, so what it must
 * never do is land somewhere other than the version it was asked for, or take a
 * hand-edited file with it.
 *
 * The versions are real cache entries under a throwaway SKILL_ISSUE_HOME: a slim copy
 * of this repo's content, each with its own mark in one skill. Only the lookups
 * that would reach GitHub are stubbed.
 */

const selfUpdateNpm = vi.hoisted(() =>
  vi.fn(async () => ({ updated: false, skipped: true, reason: "dev/test environment" })),
);

vi.mock("../self-update.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../self-update.js")>()),
  selfUpdateNpm,
}));

const REPO_ROOT = getPackageRoot();
const PROFILE = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["testing"]);
const A = "aaaaaaaaaaaa";
const B = "bbbbbbbbbbbb";
const TOO_OLD = "cccccccccccc";

function makeTmpDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** Stores a version in the cache: this repo's content for the testing profile, marked. */
function cacheVersion(version: string, change: (dir: string) => void = () => {}): void {
  const dir = makeTmpDir("skill-issue-to-content-");
  for (const name of ["profiles", "rules", "agents", "hooks", "docs", "output-styles", "templates"]) {
    copyDirSync(path.join(REPO_ROOT, name), path.join(dir, name));
  }
  for (const skill of PROFILE.skills) {
    copyDirSync(path.join(REPO_ROOT, "skills", skill), path.join(dir, "skills", skill));
  }
  fs.appendFileSync(path.join(dir, "skills", "testing", "SKILL.md"), `\nmark ${version}\n`);
  change(dir);
  storeInCache(version, dir);
  fs.rmSync(dir, { recursive: true, force: true });
}

function install(): string {
  const target = makeTmpDir("skill-issue-to-install-");
  new Installer(PROFILE, { target, dryRun: false, force: false }).run("testing");
  return target;
}

function manifestOf(target: string): SkillIssueManifest {
  return JSON.parse(fs.readFileSync(path.join(target, ".claude", "skill-issue-manifest.json"), "utf-8"));
}

function skillFile(target: string, skill: string): string {
  return path.join(target, ".claude", "skills", skill, "SKILL.md");
}

/** Every installed file and its hash, minus what an update is expected to rewrite. */
function tree(target: string): Record<string, string> {
  const root = path.join(target, ".claude");
  const files: Record<string, string> = {};
  for (const rel of fs.readdirSync(root, { recursive: true }) as string[]) {
    const file = path.join(root, rel);
    const name = rel.split(path.sep).join("/");
    if (name === "skill-issue-manifest.json" || name.startsWith(".skill-issue-trash")) continue;
    if (!fs.statSync(file).isFile()) continue;
    files[name] = crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
  }
  return files;
}

describe("update --to", { timeout: 60_000 }, () => {
  let home: string;
  let originalHome: string | undefined;
  let originalCwd: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const cleanup: string[] = [];

  beforeAll(() => {
    originalHome = process.env.SKILL_ISSUE_HOME;
    home = makeTmpDir("skill-issue-to-home-");
    process.env.SKILL_ISSUE_HOME = home;

    cacheVersion(A);
    cacheVersion(B, (dir) => {
      fs.rmSync(path.join(dir, "skills", "smoke-check"), { recursive: true });
      const profile = path.join(dir, "profiles", "testing.yaml");
      fs.writeFileSync(profile, fs.readFileSync(profile, "utf-8").replace("  - smoke-check\n", ""));
    });
    cacheVersion(TOO_OLD, (dir) => fs.rmSync(path.join(dir, "hooks", "skill-issue-hook.mjs")));
  });

  afterAll(() => {
    if (originalHome === undefined) delete process.env.SKILL_ISSUE_HOME;
    else process.env.SKILL_ISSUE_HOME = originalHome;
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  beforeEach(() => {
    originalCwd = process.cwd();
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    selfUpdateNpm.mockClear();
    fs.rmSync(path.join(home, "installations.json"), { force: true });
  });

  afterEach(() => {
    logSpy.mockRestore();
    vi.unstubAllGlobals();
    process.chdir(originalCwd);
    process.exitCode = 0;
    for (const dir of cleanup.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  function output(): string {
    return logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
  }

  /** `skill-issue update --here <opts>` run from inside `target`. */
  async function updateHere(
    target: string,
    opts: { to?: string; quiet?: boolean; dryRun?: boolean } = {},
  ): Promise<void> {
    process.chdir(target);
    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({ here: true, ...opts });
  }

  function installed(): string {
    const target = install();
    cleanup.push(target);
    return target;
  }

  it("should return to the earlier version and keep a hand-edited file when going back", async () => {
    // Arrange: on A, with one skill edited by hand
    const target = installed();
    await updateHere(target, { to: A, quiet: true });
    fs.appendFileSync(skillFile(target, "tdd-guide"), "\nmy own note\n");
    const onA = tree(target);

    // Act: forward to B, then back
    await updateHere(target, { to: B });
    const onB = { manifest: manifestOf(target), tree: tree(target), output: output() };
    await updateHere(target, { to: "previous", quiet: true });

    // Assert: B really was somewhere else
    expect(onB.manifest.source_version).toBe(B);
    expect(onB.manifest.previous_source_version).toBe(A);
    expect(onB.tree["skills/smoke-check/SKILL.md"]).toBeUndefined();
    expect(onB.tree["skills/testing/SKILL.md"]).not.toBe(onA["skills/testing/SKILL.md"]);
    expect(onB.output).toContain("update --here --to previous");

    // Assert: and A is what came back
    expect(tree(target)).toEqual(onA);
    expect(fs.readFileSync(skillFile(target, "tdd-guide"), "utf-8")).toContain("my own note");
    expect(manifestOf(target).source_version).toBe(A);
    expect(manifestOf(target).previous_source_version).toBe(B);
  });

  it("should move a hand-edited file to the trash when the two versions ship it differently", async () => {
    // Arrange: the edited skill is the one that carries each version's mark
    const target = installed();
    await updateHere(target, { to: A, quiet: true });
    fs.appendFileSync(skillFile(target, "testing"), "\nmy own note\n");

    // Act
    await updateHere(target, { to: B, quiet: true });

    // Assert
    const installedCopy = fs.readFileSync(skillFile(target, "testing"), "utf-8");
    const trashed = path.join(target, ".claude", ".skill-issue-trash", "skills", "testing", "SKILL.md");
    expect(installedCopy).toContain(`mark ${B}`);
    expect(installedCopy).not.toContain("my own note");
    expect(fs.readFileSync(trashed, "utf-8")).toContain("my own note");
  });

  it("should change nothing when the switch is a dry run", async () => {
    // Arrange
    const target = installed();
    const before = { manifest: manifestOf(target), tree: tree(target) };

    // Act
    await updateHere(target, { to: B, dryRun: true });

    // Assert
    expect(output()).toContain(`Switching version: ${getPackageVersion()} -> ${B}`);
    expect(manifestOf(target)).toEqual(before.manifest);
    expect(tree(target)).toEqual(before.tree);
  });

  it("should record the version it came from when a plain update changes version", async () => {
    // Arrange
    const target = installed();
    const manifest = { ...manifestOf(target), source_version: "0.0.1", arcane_version: "0.0.1" };
    fs.writeFileSync(path.join(target, ".claude", "skill-issue-manifest.json"), JSON.stringify(manifest));

    // Act: the content is already the same, so no file is copied
    await updateHere(target);

    // Assert
    expect(manifestOf(target).source_version).toBe(getPackageVersion());
    expect(manifestOf(target).previous_source_version).toBe("0.0.1");
    expect(byName(target, "earlier version")).toContain("0.0.1");
    expect(output()).toContain("No changes to apply");
    expect(output()).toContain("Was v0.0.1. To go back, in this installation:");
  });

  it("should leave the installation as it is when no earlier version is recorded", async () => {
    const target = installed();
    const before = { manifest: manifestOf(target), tree: tree(target) };

    await updateHere(target, { to: "previous" });

    expect(output()).toContain("No earlier version is recorded");
    expect(manifestOf(target)).toEqual(before.manifest);
    expect(tree(target)).toEqual(before.tree);
    expect(byName(target, "earlier version")).toBeNull();
  });

  it("should refuse the value when it is not a release, a commit or `previous`", async () => {
    const target = installed();
    const before = manifestOf(target);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await updateHere(target, { to: "main" });

    expect(output()).toContain('"main" is not a version');
    expect(process.exitCode).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(manifestOf(target)).toEqual(before);
  });

  it("should land on the commit of a release when given its number", async () => {
    const target = installed();
    const fetchMock = vi.fn(async (_url: unknown) =>
      new Response(JSON.stringify({ sha: A + "0".repeat(28) }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await updateHere(target, { to: "3.0.0", quiet: true });

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/commits\/v3\.0\.0$/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(manifestOf(target).source_version).toBe(A);
    expect(fs.readFileSync(skillFile(target, "testing"), "utf-8")).toContain(`mark ${A}`);
  });

  it("should stop when GitHub has no such version", async () => {
    const target = installed();
    const before = { manifest: manifestOf(target), tree: tree(target) };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));

    await updateHere(target, { to: "v9.9.9" });

    expect(output()).toContain("has no version v9.9.9");
    expect(process.exitCode).toBe(1);
    expect(manifestOf(target)).toEqual(before.manifest);
    expect(tree(target)).toEqual(before.tree);
  });

  it("should stop instead of using another version when the one asked for is out of reach", async () => {
    const target = installed();
    const before = { manifest: manifestOf(target), tree: tree(target) };
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));

    await updateHere(target, { to: "dddddddddddd" });

    expect(output()).toContain("GitHub could not be read");
    expect(process.exitCode).toBe(1);
    expect(manifestOf(target)).toEqual(before.manifest);
    expect(tree(target)).toEqual(before.tree);
  });

  it("should refuse a version when it predates a hook file this CLI wires", async () => {
    const target = installed();
    const before = { manifest: manifestOf(target), tree: tree(target) };

    await updateHere(target, { to: TOO_OLD });

    expect(output()).toContain("does not ship hooks/skill-issue-hook.mjs");
    expect(process.exitCode).toBe(1);
    expect(manifestOf(target)).toEqual(before.manifest);
    expect(tree(target)).toEqual(before.tree);
  });

  it("should take every registered installation to the version and leave the npm package alone", async () => {
    // Arrange
    const first = installed();
    const second = installed();
    const { registerInstallation } = await import("../registry.js");
    registerInstallation(first);
    registerInstallation(second);
    const elsewhere = makeTmpDir("skill-issue-to-cwd-");
    cleanup.push(elsewhere);
    process.chdir(elsewhere);
    const { updateCommand } = await import("../commands/update.js");

    // Act
    await updateCommand({ to: A });

    // Assert
    expect(manifestOf(first).source_version).toBe(A);
    expect(manifestOf(second).source_version).toBe(A);
    expect(selfUpdateNpm).not.toHaveBeenCalled();
    // The way back is always for one installation: without --here, `previous` would
    // also move the ones a run did not change.
    expect(output()).toContain("update --here --to previous");
    expect(output()).not.toMatch(/update --to previous/);

    // Each one goes back to its own: only `first` was ever anywhere else.
    await updateHere(first, { to: B, quiet: true });
    process.chdir(elsewhere);
    fs.writeFileSync(
      path.join(second, ".claude", "skill-issue-manifest.json"),
      JSON.stringify({ ...manifestOf(second), previous_source_version: undefined }),
    );
    await updateCommand({ to: "previous" });

    expect(manifestOf(first).source_version).toBe(A);
    expect(manifestOf(second).source_version).toBe(A);
    expect(output()).toContain("1 with no earlier version");
    expect(selfUpdateNpm).not.toHaveBeenCalled();
  });

  it("should still update the npm package when no version is asked for", async () => {
    const elsewhere = makeTmpDir("skill-issue-to-cwd-");
    cleanup.push(elsewhere);
    process.chdir(elsewhere);
    const { updateCommand } = await import("../commands/update.js");

    await updateCommand({ dryRun: true });

    expect(selfUpdateNpm).toHaveBeenCalledTimes(1);
  });

  /** The detail of one doctor check, or null when the doctor does not report it. */
  function byName(target: string, name: string): string | null {
    const probes = { findBash: () => "bash", checkSyntax: () => null };
    return diagnose(target, probes).find((c) => c.name === name)?.detail ?? null;
  }
});

/**
 * A version fetched by name is the newest thing on disk by date and an older one by
 * content, and the offline fallback of a plain update reads "newest". So named
 * versions live in their own folder, and `cache/` stays what it was: heads of main.
 */
describe("versions fetched by name", () => {
  const OLDER_HEAD = "1111111aaaaa";
  const NAMED = "2222222bbbbb";
  let home: string;
  let originalHome: string | undefined;
  let originalSource: string | undefined;
  const cleanup: string[] = [];

  beforeEach(() => {
    originalHome = process.env.SKILL_ISSUE_HOME;
    originalSource = process.env.SKILL_ISSUE_SOURCE;
    home = makeTmpDir("skill-issue-to-named-");
    cleanup.push(home);
    process.env.SKILL_ISSUE_HOME = home;
    delete process.env.SKILL_ISSUE_SOURCE;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalHome === undefined) delete process.env.SKILL_ISSUE_HOME;
    else process.env.SKILL_ISSUE_HOME = originalHome;
    if (originalSource !== undefined) process.env.SKILL_ISSUE_SOURCE = originalSource;
    for (const dir of cleanup.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  /** The least a folder needs to count as a content root. */
  function contentRoot(): string {
    const dir = path.join(makeTmpDir("skill-issue-to-root-"), "content");
    cleanup.push(path.dirname(dir));
    fs.mkdirSync(path.join(dir, "profiles"), { recursive: true });
    fs.mkdirSync(path.join(dir, "skills", "one"), { recursive: true });
    fs.writeFileSync(path.join(dir, "profiles", "core.yaml"), "name: core\n");
    fs.writeFileSync(path.join(dir, "skills", "one", "SKILL.md"), "one\n");
    return dir;
  }

  /**
   * GitHub answering for one commit: its hash for any ref, how far it is from main,
   * and its tarball (a gzipped archive with one top folder). Returns the stub.
   */
  function github(sha: string, compare: { behindBy: number } | { status: number } = { behindBy: 0 }) {
    const root = contentRoot();
    const file = path.join(path.dirname(root), "repo.tar.gz");
    tar.create({ gzip: true, file, cwd: path.dirname(root), sync: true }, [path.basename(root)]);
    const tarball = new Uint8Array(fs.readFileSync(file));
    const stub = vi.fn(async (url: unknown) => {
      if (String(url).includes("/tarball/")) return new Response(tarball);
      if (String(url).includes("/compare/")) {
        return "status" in compare
          ? new Response("{}", { status: compare.status })
          : new Response(JSON.stringify({ behind_by: compare.behindBy }), { status: 200 });
      }
      return new Response(JSON.stringify({ sha: sha + "0".repeat(28) }), { status: 200 });
    });
    vi.stubGlobal("fetch", stub);
    return stub;
  }

  function goOffline(): void {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
  }

  function requested(stub: ReturnType<typeof github>, part: string): number {
    return stub.mock.calls.filter((call) => String(call[0]).includes(part)).length;
  }

  it("should keep a version fetched by name out of the cache and not fall back to it when offline", async () => {
    // Arrange: a head cached earlier, and GitHub ready to serve the named version
    storeInCache(OLDER_HEAD, contentRoot());
    github(NAMED);
    const { resolveContentSourceAt, resolveContentSource } = await import("../content-source.js");

    // Act: fetch the named version the way `--to` does, then resolve with no network
    const named = await resolveContentSourceAt(NAMED, { quiet: true });
    await named.getContentRoot();
    goOffline();
    const fallback = await resolveContentSource({ quiet: true });
    const again = await resolveContentSourceAt(NAMED, { quiet: true });

    // Assert
    expect(isCached(NAMED)).toBe(false);
    expect(isCached(NAMED, true)).toBe(true);
    expect(fallback.type).toBe("cache");
    await expect(fallback.getVersion()).resolves.toBe(OLDER_HEAD);
    await expect(again.getContentRoot()).resolves.toBe(getCachePath(NAMED, true));
  });

  it("should fall back to the head when that same commit was first fetched by name", async () => {
    // Arrange: `--to` names the commit that is the head of main
    storeInCache(OLDER_HEAD, contentRoot());
    github(NAMED);
    const { resolveContentSourceAt, resolveContentSource } = await import("../content-source.js");
    await (await resolveContentSourceAt(NAMED, { quiet: true })).getContentRoot();

    // Act: a plain update online, then one with no network
    await (await resolveContentSource({ quiet: true })).getContentRoot();
    goOffline();
    const fallback = await resolveContentSource({ quiet: true });

    // Assert
    expect(isCached(NAMED)).toBe(true);
    await expect(fallback.getVersion()).resolves.toBe(NAMED);
  });

  it("should fall back to the bundled content when only versions fetched by name are on disk", async () => {
    // Arrange
    storeInCache(NAMED, contentRoot(), true);
    goOffline();
    const { resolveContentSource } = await import("../content-source.js");

    // Act
    const fallback = await resolveContentSource({ quiet: true });

    // Assert
    expect(fallback.type).toBe("bundled");
  });

  it("should find the installed version when `update --to` put it with the named ones", async () => {
    // Arrange: no network and nothing in the cache, so any fallback would be another version
    storeInCache(NAMED, contentRoot(), true);
    goOffline();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { resolveContentSourceForVersion } = await import("../content-source.js");

    // Act: how `remove` and `worktree` read the definitions of the installed version
    const source = await resolveContentSourceForVersion(NAMED);
    const warnings = warn.mock.calls.length;
    log.mockRestore();
    warn.mockRestore();

    // Assert
    await expect(source.getVersion()).resolves.toBe(NAMED);
    await expect(source.getContentRoot()).resolves.toBe(getCachePath(NAMED, true));
    expect(warnings).toBe(0);
  });

  it("should refuse a commit when it is not in the history of main", async () => {
    // Arrange: GitHub still serves the commit, two commits off main
    const stub = github(NAMED, { behindBy: 2 });
    const { resolveContentSourceAt } = await import("../content-source.js");

    // Act
    const attempt = resolveContentSourceAt(NAMED, { quiet: true });

    // Assert
    await expect(attempt).rejects.toThrow("is not in the history of main");
    expect(requested(stub, "/tarball/")).toBe(0);
    expect(fs.existsSync(path.join(home, "versions"))).toBe(false);
    expect(fs.existsSync(path.join(home, "cache"))).toBe(false);
  });

  it("should stop when GitHub cannot say whether the commit is in main", async () => {
    // Arrange
    const stub = github(NAMED, { status: 403 });
    const { resolveContentSourceAt } = await import("../content-source.js");

    // Act
    const attempt = resolveContentSourceAt(NAMED, { quiet: true });

    // Assert
    await expect(attempt).rejects.toThrow(`Could not check that version ${NAMED} is in main`);
    expect(requested(stub, "/tarball/")).toBe(0);
  });

  it("should ask GitHub for the short form of the comparison", async () => {
    // Arrange
    const stub = github(NAMED);
    const { resolveContentSourceAt } = await import("../content-source.js");

    // Act
    await resolveContentSourceAt(NAMED, { quiet: true });

    // Assert: the first page of a comparison lists every changed file
    const compare = stub.mock.calls.map((call) => String(call[0])).find((url) => url.includes("/compare/"));
    expect(compare).toBe(
      `https://api.github.com/repos/SebastianLuser/Claude-Code-Arcane/compare/${NAMED}${"0".repeat(28)}...main?per_page=1&page=2`,
    );
  });
});

describe("versionRef", () => {
  it.each([
    ["v3.6.0", "v3.6.0"],
    ["3.6.0", "v3.6.0"],
    ["15cf00a", "15cf00a"],
    ["15CF00A1B2C3", "15cf00a1b2c3"],
    ["a".repeat(40), "a".repeat(40)],
  ])("should read %s as %s", (version, ref) => {
    expect(versionRef(version)).toBe(ref);
  });

  it.each(["main", "previous", "", "v3.6", "abc123", "../../etc", "v3.6.0/..", "a".repeat(41), "feat/x"])(
    "should reject %j",
    (version) => {
      expect(versionRef(version)).toBeNull();
    },
  );
});
