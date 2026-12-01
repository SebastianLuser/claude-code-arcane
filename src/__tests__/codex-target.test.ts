import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { getPackageRoot } from "../utils.js";
import { mergeProfiles } from "../profiles.js";
import { CLAUDE_FOLDER, CLAUDE_INSTRUCTIONS, readSkill, shippedAgents, skillFindings } from "../portability.js";
import { CODEX_NOTES, codexHashes, renderCodex, rewritePaths, withNotes } from "../targets/codex.js";
import { hashDirectory } from "../content-hash.js";
import type { ArcaneManifest } from "../types.js";

const REPO_ROOT = getPackageRoot();
const SKILLS = path.join(".agents", "skills");

function filesUnder(dir: string): string[] {
  return (fs.readdirSync(dir, { recursive: true }) as string[]).filter((rel) => fs.statSync(path.join(dir, rel)).isFile());
}

function codexManifest(target: string): ArcaneManifest {
  return JSON.parse(fs.readFileSync(path.join(target, ".codex", "arcane-manifest.json"), "utf-8"));
}

function writeCodexManifest(target: string, manifest: ArcaneManifest): void {
  fs.writeFileSync(path.join(target, ".codex", "arcane-manifest.json"), JSON.stringify(manifest, null, 2));
}

function stampOldVersion(target: string, changes: Partial<ArcaneManifest> = {}): void {
  writeCodexManifest(target, { ...codexManifest(target), source_version: "0.0.1", arcane_version: "0.0.1", ...changes });
}

function dirHash(dir: string): string {
  return createHash("sha256").update(JSON.stringify(hashDirectory(dir))).digest("hex");
}

describe("rewritePaths", () => {
  it("should send Claude Code's folders and instructions file to where Codex reads them", () => {
    // Arrange
    const text = "Read `.claude/skills/x/SKILL.md`, then .claude/docs/a.md and CLAUDE.md; ~/.claude/rules too.";

    // Act
    const rewritten = rewritePaths(text);

    // Assert
    expect(rewritten).toBe("Read `.agents/skills/x/SKILL.md`, then .codex/docs/a.md and AGENTS.md; ~/.codex/rules too.");
  });

  it("should leave names that only start like the folder or the file", () => {
    // Arrange
    const text = ".claude-plugin/plugin.json, ~/.claude.json, .claude.bak/, MY_CLAUDE.md, CLAUDE.mdx";

    // Act
    const rewritten = rewritePaths(text);

    // Assert
    expect(rewritten).toBe(text);
  });
});

describe("withNotes", () => {
  it("should put the notes right after the frontmatter", () => {
    // Arrange
    const skillMd = "---\nname: x\ndescription: y\n---\n\n# X\n";

    // Act
    const result = withNotes(skillMd, ["one", "two"]);

    // Assert
    expect(result).toBe("---\nname: x\ndescription: y\n---\n\n> **In Codex CLI:**\n> - one\n> - two\n\n# X\n");
  });

  it("should leave the file as it is when there is nothing to note", () => {
    // Arrange
    const skillMd = "---\nname: x\n---\nbody";

    // Act + Assert
    expect(withNotes(skillMd, [])).toBe(skillMd);
  });
});

describe("renderCodex", () => {
  it("should rewrite Markdown and leave a script that names .claude as it is", () => {
    // Arrange
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "arcane-codex-root-"));
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "arcane-codex-out-"));
    const skill = path.join(root, "skills", "fake");
    fs.mkdirSync(skill, { recursive: true });
    fs.writeFileSync(path.join(skill, "SKILL.md"), "---\nname: fake\ndescription: d\n---\nSee .claude/rules/x.md\n");
    const script = 'ROOT = ".claude/skills/fake"\n';
    fs.writeFileSync(path.join(skill, "run.py"), script);
    const merged = { ...mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core"]), skills: ["fake"], agents: [] };

    // Act
    renderCodex(root, merged, out);

    // Assert
    const dst = path.join(out, SKILLS, "fake");
    expect(fs.readFileSync(path.join(dst, "SKILL.md"), "utf-8")).toContain("See .codex/rules/x.md");
    expect(fs.readFileSync(path.join(dst, "run.py"), "utf-8")).toBe(script);
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  });
});

describe("install --agent codex", () => {
  let target: string;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    target = fs.mkdtempSync(path.join(os.tmpdir(), "arcane-codex-test-"));
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    process.exitCode = undefined;
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const output = () => logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");

  async function install(profile: string): Promise<void> {
    const { installCommand } = await import("../commands/install.js");
    await installCommand(profile, { target, agent: "codex", source: "bundled" });
  }

  it("should write every skill of the profile where Codex reads them and nothing into .claude", async () => {
    // Arrange
    const merged = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core"]);

    // Act
    await install("core");

    // Assert
    expect(fs.readdirSync(path.join(target, SKILLS)).sort()).toEqual([...merged.skills].sort());
    expect(fs.existsSync(path.join(target, ".claude"))).toBe(false);
  });

  it("should leave no Claude Code path in the Markdown it writes", async () => {
    // Act
    await install("core+agile");

    // Assert
    const markdown = [path.join(target, SKILLS), path.join(target, ".codex", "docs")].flatMap((dir) =>
      filesUnder(dir).filter((rel) => rel.endsWith(".md")).map((rel) => path.join(dir, rel)),
    );
    const naming = markdown.filter((file) => {
      const text = fs.readFileSync(file, "utf-8");
      return CLAUDE_FOLDER.test(text) || CLAUDE_INSTRUCTIONS.test(text);
    });
    expect(markdown.length).toBeGreaterThan(60);
    expect(naming).toEqual([]);
  });

  it("should copy every file that is not Markdown byte for byte", async () => {
    // Arrange
    const merged = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core", "agile"]);

    // Act
    await install("core+agile");

    // Assert
    const changed = merged.skills.flatMap((skill) => {
      const src = path.join(REPO_ROOT, "skills", skill);
      const dst = path.join(target, SKILLS, skill);
      return filesUnder(dst)
        .filter((rel) => !rel.endsWith(".md"))
        .filter((rel) => !fs.readFileSync(path.join(src, rel)).equals(fs.readFileSync(path.join(dst, rel))))
        .map((rel) => `${skill}/${rel}`);
    });
    expect(changed).toEqual([]);
  });

  it("should note in SKILL.md what to do where a skill relies on Claude Code", async () => {
    // Arrange
    const merged = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core", "agile"]);
    const agents = shippedAgents(REPO_ROOT);
    const expected = merged.skills.map((skill) => ({
      skill,
      notes: skillFindings(readSkill(path.join(REPO_ROOT, "skills", skill)), agents).flatMap((f) => CODEX_NOTES[f.code] ?? []),
    }));

    // Act
    await install("core+agile");

    // Assert
    const noted = expected.filter((e) => e.notes.length > 0);
    expect(noted.map((e) => e.skill)).toEqual(expect.arrayContaining(["sprint-plan", "what-next"]));
    for (const { skill, notes } of expected) {
      const skillMd = fs.readFileSync(path.join(target, SKILLS, skill, "SKILL.md"), "utf-8");
      for (const note of Object.values(CODEX_NOTES)) {
        expect(skillMd.includes(`> - ${note}`), `${skill}: ${note}`).toBe(notes.includes(note!));
      }
    }
  });

  it("should record what it wrote in a manifest of its own", async () => {
    // Act
    await install("core");

    // Assert
    const manifest = codexManifest(target);
    expect(manifest.agent).toBe("codex");
    expect(manifest.profile_command).toBe("core");
    expect(manifest.content_hashes?.skills).toEqual(codexHashes(target).skills);
    expect(manifest.content_hashes?.docs).toEqual(codexHashes(target).docs);
  });

  it("should warn when the skill catalog passes what Codex shows the model", async () => {
    // Act
    await install("core+agile");

    // Assert
    expect(output()).toMatch(/Skill catalog: \d+ of 8000 characters/);
  });

  it("should not warn about the catalog when the profile fits", async () => {
    // Act
    await install("core");

    // Assert
    expect(output()).not.toContain("Skill catalog");
  });

  it("should refuse an agent it does not know and write nothing", async () => {
    // Arrange
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { installCommand } = await import("../commands/install.js");

    // Act
    await installCommand("core", { target, agent: "cursor", source: "bundled" });

    // Assert
    errSpy.mockRestore();
    expect(process.exitCode).toBe(1);
    expect(fs.readdirSync(target)).toEqual([]);
  });

  it("should move a same-named skill the user had to the trash instead of overwriting it", async () => {
    // Arrange
    const mine = path.join(target, SKILLS, "commit");
    fs.mkdirSync(mine, { recursive: true });
    fs.writeFileSync(path.join(mine, "SKILL.md"), "---\nname: commit\ndescription: mine\n---\n");

    // Act
    await install("core");

    // Assert
    const trashed = path.join(target, ".codex", ".arcane-trash", "skills", "commit", "SKILL.md");
    expect(fs.readFileSync(trashed, "utf-8")).toContain("description: mine");
    expect(fs.readFileSync(path.join(mine, "SKILL.md"), "utf-8")).not.toContain("description: mine");
  });

  it("should move to the trash a skill an earlier install wrote and this profile no longer has", async () => {
    // Arrange
    await install("core+agile");
    const agileOnly = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core", "agile"]).skills.filter(
      (s) => !mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core"]).skills.includes(s),
    )[0];

    // Act
    await install("core");

    // Assert
    expect(fs.existsSync(path.join(target, SKILLS, agileOnly))).toBe(false);
    expect(fs.existsSync(path.join(target, ".codex", ".arcane-trash", "skills", agileOnly, "SKILL.md"))).toBe(true);
  });

  it("should keep a Codex-only install in the registry", async () => {
    // Arrange
    await install("core");

    // Act
    const { pruneRegistry } = await import("../registry.js");
    const alive = pruneRegistry().map((e) => path.resolve(e.path));

    // Assert
    expect(alive).toContain(path.resolve(target));
  });
});

describe("update of a Codex install", () => {
  let target: string;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    target = fs.mkdtempSync(path.join(os.tmpdir(), "arcane-codex-update-"));
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const { installCommand } = await import("../commands/install.js");
    await installCommand("core", { target, agent: "codex", source: "bundled" });
  });

  afterEach(() => {
    logSpy.mockRestore();
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  async function update(force = false): Promise<void> {
    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(target, { source: "bundled", force });
  }

  const skillMd = (name: string) => path.join(target, SKILLS, name, "SKILL.md");

  it("should bring a skill nobody edited up to the source", async () => {
    // Arrange: the install holds an older copy that the manifest recorded as written by Arcane
    fs.writeFileSync(skillMd("commit"), "---\nname: commit\ndescription: old\n---\n");
    const old = dirHash(path.join(target, SKILLS, "commit"));
    const manifest = codexManifest(target);
    stampOldVersion(target, { content_hashes: { ...manifest.content_hashes!, skills: { ...manifest.content_hashes!.skills, commit: old } } });

    // Act
    await update();

    // Assert
    expect(fs.readFileSync(skillMd("commit"), "utf-8")).not.toContain("description: old");
    expect(codexManifest(target).content_hashes?.skills.commit).toBe(dirHash(path.join(target, SKILLS, "commit")));
  });

  it("should leave a skill the user edited and keep its recorded hash", async () => {
    // Arrange
    const recorded = codexManifest(target).content_hashes!.skills.commit;
    fs.appendFileSync(skillMd("commit"), "\nmy edit\n");
    stampOldVersion(target);

    // Act
    await update();

    // Assert
    expect(fs.readFileSync(skillMd("commit"), "utf-8")).toContain("my edit");
    expect(codexManifest(target).content_hashes?.skills.commit).toBe(recorded);
  });

  it("should overwrite the edited skill under --force", async () => {
    // Arrange
    fs.appendFileSync(skillMd("commit"), "\nmy edit\n");
    stampOldVersion(target);

    // Act
    await update(true);

    // Assert
    expect(fs.readFileSync(skillMd("commit"), "utf-8")).not.toContain("my edit");
  });

  it("should keep a skill the user wrote and not claim it", async () => {
    // Arrange
    const mine = path.join(target, SKILLS, "my-own");
    fs.mkdirSync(mine);
    fs.writeFileSync(path.join(mine, "SKILL.md"), "---\nname: my-own\ndescription: mine\n---\n");
    stampOldVersion(target);

    // Act
    await update();

    // Assert
    expect(fs.existsSync(path.join(mine, "SKILL.md"))).toBe(true);
    expect(codexManifest(target).content_hashes?.skills).not.toHaveProperty("my-own");
  });

  it("should move a skill the profile no longer ships to the trash", async () => {
    // Arrange: an earlier version shipped a skill this one does not
    const gone = path.join(target, SKILLS, "retired-skill");
    fs.mkdirSync(gone);
    fs.writeFileSync(path.join(gone, "SKILL.md"), "---\nname: retired-skill\ndescription: old\n---\n");
    const manifest = codexManifest(target);
    stampOldVersion(target, {
      content_hashes: { ...manifest.content_hashes!, skills: { ...manifest.content_hashes!.skills, "retired-skill": dirHash(gone) } },
    });

    // Act
    await update();

    // Assert
    expect(fs.existsSync(gone)).toBe(false);
    expect(fs.existsSync(path.join(target, ".codex", ".arcane-trash", "skills", "retired-skill", "SKILL.md"))).toBe(true);
    expect(codexManifest(target).content_hashes?.skills).not.toHaveProperty("retired-skill");
  });

  it("should update both installs when the project has Claude Code's and Codex's", async () => {
    // Arrange
    const { installCommand } = await import("../commands/install.js");
    await installCommand("core", { target, source: "bundled" });
    fs.appendFileSync(path.join(target, ".claude", "skills", "commit", "SKILL.md"), "\nclaude edit\n");
    const claudeManifest = path.join(target, ".claude", "arcane-manifest.json");
    fs.writeFileSync(claudeManifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(claudeManifest, "utf-8")), source_version: "0.0.1" }));
    fs.writeFileSync(skillMd("commit"), "---\nname: commit\ndescription: old\n---\n");
    const manifest = codexManifest(target);
    stampOldVersion(target, {
      content_hashes: { ...manifest.content_hashes!, skills: { ...manifest.content_hashes!.skills, commit: dirHash(path.join(target, SKILLS, "commit")) } },
    });

    // Act
    await update();

    // Assert
    expect(JSON.parse(fs.readFileSync(claudeManifest, "utf-8")).source_version).not.toBe("0.0.1");
    expect(fs.readFileSync(path.join(target, ".claude", "skills", "commit", "SKILL.md"), "utf-8")).toContain("claude edit");
    expect(fs.readFileSync(skillMd("commit"), "utf-8")).not.toContain("description: old");
  });

  it("should leave an up-to-date install and its files alone", async () => {
    // Arrange
    const before = codexManifest(target);

    // Act
    await update();

    // Assert
    expect(codexManifest(target)).toEqual(before);
    expect(fs.existsSync(path.join(target, ".claude"))).toBe(false);
  });
});
