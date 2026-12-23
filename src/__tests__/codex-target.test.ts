import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { getPackageRoot } from "../utils.js";
import { mergeProfiles } from "../profiles.js";
import { CLAUDE_FOLDER, CLAUDE_INSTRUCTIONS, markdownBody, readSkill, shippedAgents, skillFindings } from "../portability.js";
import {
  agentToml,
  BLOCK_END,
  BLOCK_START,
  CODEX_GUARD,
  CODEX_NOTES,
  codexHashes,
  pathScopedRules,
  readBlock,
  renderCodex,
  rewritePaths,
  RULES_BLOCK,
  withBlock,
  withCodexGuard,
  withNotes,
} from "../targets/codex.js";
import { hashDirectory } from "../content-hash.js";
import type { SkillIssueManifest } from "../types.js";

const REPO_ROOT = getPackageRoot();
const SKILLS = path.join(".agents", "skills");

function filesUnder(dir: string): string[] {
  return (fs.readdirSync(dir, { recursive: true }) as string[]).filter((rel) => fs.statSync(path.join(dir, rel)).isFile());
}

function codexManifest(target: string): SkillIssueManifest {
  return JSON.parse(fs.readFileSync(path.join(target, ".codex", "skill-issue-manifest.json"), "utf-8"));
}

function writeCodexManifest(target: string, manifest: SkillIssueManifest): void {
  fs.writeFileSync(path.join(target, ".codex", "skill-issue-manifest.json"), JSON.stringify(manifest, null, 2));
}

function stampOldVersion(target: string, changes: Partial<SkillIssueManifest> = {}): void {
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
    expect(rewritten).toBe("Read `.agents/skills/x/SKILL.md`, then .agents/docs/a.md and AGENTS.md; ~/.codex/rules too.");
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
    expect(result).toBe("---\nname: x\ndescription: y\n---\n\n> **Outside Claude Code:**\n> - one\n> - two\n\n# X\n");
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
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-root-"));
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-out-"));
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
    target = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-test-"));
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
    const markdown = [path.join(target, SKILLS), path.join(target, ".agents", "docs")].flatMap((dir) =>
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
    const trashed = path.join(target, ".codex", ".skill-issue-trash", "skills", "commit", "SKILL.md");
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
    expect(fs.existsSync(path.join(target, ".codex", ".skill-issue-trash", "skills", agileOnly, "SKILL.md"))).toBe(true);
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
    target = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-update-"));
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
    // Arrange: the install holds an older copy that the manifest recorded as written by skill-issue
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
    expect(fs.existsSync(path.join(target, ".codex", ".skill-issue-trash", "skills", "retired-skill", "SKILL.md"))).toBe(true);
    expect(codexManifest(target).content_hashes?.skills).not.toHaveProperty("retired-skill");
  });

  it("should update both installs when the project has Claude Code's and Codex's", async () => {
    // Arrange
    const { installCommand } = await import("../commands/install.js");
    await installCommand("core", { target, source: "bundled" });
    fs.appendFileSync(path.join(target, ".claude", "skills", "commit", "SKILL.md"), "\nclaude edit\n");
    const claudeManifest = path.join(target, ".claude", "skill-issue-manifest.json");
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

describe("AGENTS.md block", () => {
  const block = `${BLOCK_START}\n\nrules\n\n${BLOCK_END}`;

  it("should put the block where the old one was and leave the text around it", () => {
    // Arrange
    const text = `# Mine\n\n${BLOCK_START}\nold\n${BLOCK_END}\n\n## After\n`;

    // Act
    const result = withBlock(text, block);

    // Assert
    expect(result).toBe(`# Mine\n\n${block}\n\n## After\n`);
  });

  it("should append the block after the user's text when the file has none", () => {
    // Act + Assert
    expect(withBlock("# Mine\n", block)).toBe(`# Mine\n\n${block}\n`);
    expect(withBlock("", block)).toBe(`${block}\n`);
  });

  it("should take the block out and join the text on either side", () => {
    // Arrange
    const text = `# Mine\n\n${block}\n\n## After\n`;

    // Act + Assert
    expect(withBlock(text, null)).toBe("# Mine\n\n## After\n");
    expect(withBlock(`${block}\n`, null)).toBe("");
  });

  it("should keep the file's CRLF line ends and read the block back the same", () => {
    // Arrange
    const text = "# Mine\r\n";

    // Act
    const result = withBlock(text, block);

    // Assert
    expect(result).toBe(`# Mine\r\n\r\n${block.replace(/\n/g, "\r\n")}\r\n`);
    expect(readBlock(result)).toBe(block);
  });
});

describe("agentToml", () => {
  it("should keep the name, the description and the instructions, and nothing else", () => {
    // Arrange
    const md = "---\nname: a\ndescription: \"Does \\\"x\\\"\"\nmodel: opus\ntools: Read\n---\n\nYou are A. Read .claude/rules/x.md.\n";

    // Act
    const toml = agentToml(md, "fallback");

    // Assert
    expect(toml).toBe("name = \"a\"\ndescription = \"Does \\\"x\\\"\"\ndeveloper_instructions = '''\nYou are A. Read .codex/rules/x.md.\n'''\n");
  });

  it("should fall back to a basic string when the instructions hold three single quotes", () => {
    // Act
    const toml = agentToml("---\nname: a\ndescription: d\n---\nUse ''' here\n", "a");

    // Assert
    expect(toml).toContain("developer_instructions = \"Use ''' here\"");
  });

  it("should give no role to an agent Codex would reject", () => {
    // Act + Assert
    expect(agentToml("---\nname: a\n---\nbody\n", "a")).toBeNull();
    expect(agentToml("---\nname: a\ndescription: d\n---\n\n", "a")).toBeNull();
  });
});

describe("rules and agents for Codex", () => {
  let target: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    target = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-rules-"));
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    cwdSpy = vi.spyOn(process, "cwd").mockReturnValue(target);
  });

  afterEach(() => {
    logSpy.mockRestore();
    cwdSpy.mockRestore();
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const agentsMd = () => fs.readFileSync(path.join(target, RULES_BLOCK), "utf-8");
  const output = () => logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");

  async function install(profile: string): Promise<void> {
    const { installCommand } = await import("../commands/install.js");
    await installCommand(profile, { target, agent: "codex", source: "bundled" });
  }

  async function update(force = false): Promise<void> {
    const { updateTarget } = await import("../commands/update.js");
    await updateTarget(target, { source: "bundled", force });
  }

  async function remove(...items: string[]): Promise<void> {
    const { removeCommand } = await import("../commands/remove.js");
    await removeCommand(items, { source: "bundled" });
  }

  /** Record `block` in the install as what an older version wrote. */
  function stampOldBlock(block: string): void {
    const manifest = codexManifest(target);
    const hash = createHash("sha256").update(block).digest("hex");
    stampOldVersion(target, { content_hashes: { ...manifest.content_hashes!, rules: { [RULES_BLOCK]: hash } } });
  }

  it("should write the always-on rules in a block after the user's own AGENTS.md text", async () => {
    // Arrange
    fs.writeFileSync(path.join(target, RULES_BLOCK), "# Mine\n\nkeep this\n");
    const merged = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["core"]);
    const bodies = merged.rules.universal.map((r) =>
      markdownBody(fs.readFileSync(path.join(REPO_ROOT, "rules", `${r}.md`), "utf-8")).replace(/\r\n/g, "\n").trim(),
    );

    // Act
    await install("core");

    // Assert
    const text = agentsMd();
    expect(text.startsWith(`# Mine\n\nkeep this\n\n${BLOCK_START}`)).toBe(true);
    for (const body of bodies) expect(text).toContain(rewritePaths(body));
    expect(text).not.toMatch(CLAUDE_FOLDER);
    expect(codexManifest(target).content_hashes?.rules).toHaveProperty(RULES_BLOCK);
  });

  it("should leave out the rules scoped with paths: and name them", async () => {
    // Arrange
    const merged = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["backend-go"]);
    const scoped = pathScopedRules(REPO_ROOT, merged);

    // Act
    await install("backend-go");

    // Assert
    expect(scoped.length).toBeGreaterThan(0);
    for (const rule of scoped) {
      const first = markdownBody(fs.readFileSync(path.join(REPO_ROOT, "rules", `${rule}.md`), "utf-8")).trim().split("\n")[0];
      expect(agentsMd()).not.toContain(first);
    }
    expect(output()).toContain(`Left out, scoped with paths: (Codex has no equivalent): ${scoped.join(", ")}.`);
  });

  it("should write each agent of the profile as a Codex role", async () => {
    // Act
    await install("finance");

    // Assert
    const toml = fs.readFileSync(path.join(target, ".codex", "agents", "business", "financial-analyst.toml"), "utf-8");
    expect(toml.startsWith('name = "financial-analyst"\ndescription = "')).toBe(true);
    expect(toml).toContain("developer_instructions = '''\n");
    expect(toml).not.toMatch(/^(model|tools) =/m);
    expect(fs.readdirSync(path.join(target, ".codex", "agents", "business"))).toEqual(["financial-analyst.toml"]);
    expect(Object.keys(codexManifest(target).content_hashes?.agents ?? {})).toEqual(["business"]);
  });

  it("should bring a rules block nobody edited up to the source and keep the text after it", async () => {
    // Arrange
    await install("core");
    const old = `${BLOCK_START}\n\nold rules\n\n${BLOCK_END}`;
    fs.writeFileSync(path.join(target, RULES_BLOCK), `${old}\n\n## Mine\n`);
    stampOldBlock(old);

    // Act
    await update();

    // Assert
    expect(agentsMd()).not.toContain("old rules");
    expect(agentsMd()).toContain("# Verification Rule");
    expect(agentsMd().endsWith("\n\n## Mine\n")).toBe(true);
  });

  it("should leave a rules block the user edited", async () => {
    // Arrange
    await install("core");
    fs.writeFileSync(path.join(target, RULES_BLOCK), agentsMd().replace(BLOCK_END, `my own line\n\n${BLOCK_END}`));
    stampOldVersion(target);

    // Act
    await update();

    // Assert
    expect(agentsMd()).toContain("my own line");
  });

  it("should keep a copy of an edited block in the trash when the source changed it too", async () => {
    // Arrange
    await install("core");
    const edited = `${BLOCK_START}\n\nedited by the user\n\n${BLOCK_END}`;
    fs.writeFileSync(path.join(target, RULES_BLOCK), `# Top\n\n${edited}\n\n## After\n`);
    stampOldBlock(`${BLOCK_START}\n\nwhat skill-issue wrote\n\n${BLOCK_END}`);

    // Act
    await update();

    // Assert
    const trashed = fs.readFileSync(path.join(target, ".codex", ".skill-issue-trash", "rules", RULES_BLOCK), "utf-8");
    expect(trashed).toBe(`${edited}\n`);
    expect(agentsMd()).toMatch(new RegExp(`^# Top\\n\\n${BLOCK_START}[\\s\\S]*# Verification Rule[\\s\\S]*${BLOCK_END}\\n\\n## After\\n$`));
  });

  it("should move an agent division the profile no longer ships to the trash", async () => {
    // Arrange
    await install("finance");
    const gone = path.join(target, ".codex", "agents", "retired");
    fs.mkdirSync(gone);
    fs.writeFileSync(path.join(gone, "old.toml"), 'name = "old"\n');
    const manifest = codexManifest(target);
    stampOldVersion(target, {
      content_hashes: { ...manifest.content_hashes!, agents: { ...manifest.content_hashes!.agents, retired: dirHash(gone) } },
    });

    // Act
    await update();

    // Assert
    expect(fs.existsSync(gone)).toBe(false);
    expect(fs.existsSync(path.join(target, ".codex", ".skill-issue-trash", "agents", "retired", "old.toml"))).toBe(true);
  });

  it("should remove a profile's skills and agents from a Codex install and record what stays", async () => {
    // Arrange
    await install("finance");

    // Act
    await remove("+finance");

    // Assert
    expect(fs.existsSync(path.join(target, SKILLS, "financial-analyst"))).toBe(false);
    expect(fs.existsSync(path.join(target, ".codex", "agents", "business"))).toBe(false);
    expect(fs.existsSync(path.join(target, ".codex", ".skill-issue-trash", "agents", "business", "financial-analyst.toml"))).toBe(true);
    const manifest = codexManifest(target);
    expect(manifest.profile_command).toBe("");
    expect(manifest.installed_skills).not.toContain("financial-analyst");
    expect(manifest.content_hashes?.agents).toEqual({});
    expect(manifest.content_hashes?.skills).not.toHaveProperty("financial-analyst");
  });

  it("should take a removed profile's rules out of the block", async () => {
    // Arrange
    await install("review-flow");
    const merged = mergeProfiles(path.join(REPO_ROOT, "profiles"), ["review-flow"]);
    const extra = merged.rules.universal.find((r) => !mergeProfiles(path.join(REPO_ROOT, "profiles"), []).rules.universal.includes(r))!;
    const heading = markdownBody(fs.readFileSync(path.join(REPO_ROOT, "rules", `${extra}.md`), "utf-8")).trim().split("\n")[0];
    expect(agentsMd()).toContain(heading);

    // Act
    await remove("+review-flow");

    // Assert
    expect(agentsMd()).not.toContain(heading);
    expect(agentsMd()).toContain("# Verification Rule");
    expect(codexManifest(target).content_hashes?.rules[RULES_BLOCK]).toBe(codexHashes(target).rules[RULES_BLOCK]);
  });

  it("should remove one skill from a Codex install", async () => {
    // Arrange
    await install("finance");

    // Act
    await remove("saas-metrics-coach");

    // Assert
    expect(fs.existsSync(path.join(target, SKILLS, "saas-metrics-coach"))).toBe(false);
    expect(fs.existsSync(path.join(target, SKILLS, "financial-analyst"))).toBe(true);
    expect(codexManifest(target).installed_skills).not.toContain("saas-metrics-coach");
  });

  it("should report a Codex install as healthy, then name what went missing from it", async () => {
    // Arrange
    await install("finance");
    const { diagnose } = await import("../commands/doctor.js");
    const content = () => diagnose(target).find((c) => c.name === "codex content")!;
    expect(content().verdict).toBe("ok");

    // Act
    fs.rmSync(path.join(target, SKILLS, "financial-analyst"), { recursive: true });
    fs.writeFileSync(path.join(target, RULES_BLOCK), "# only mine\n");

    // Assert
    expect(content().verdict).toBe("fail");
    expect(content().detail).toBe(`missing from disk: skill financial-analyst, the rules block in ${RULES_BLOCK}`);
  });
});

describe("withCodexGuard", () => {
  const userHook = { matcher: "Bash", hooks: [{ type: "command", command: "my-check" }] };

  it("should add the guard after the user's own PreToolUse hooks and keep their other events", () => {
    // Arrange
    const file = { description: "mine", hooks: { PreToolUse: [userHook], Stop: [{ hooks: [{ type: "command", command: "bye" }] }] } };

    // Act
    const next = withCodexGuard(file, true);

    // Assert
    expect(next.description).toBe("mine");
    expect(next.hooks!.PreToolUse).toEqual([userHook, CODEX_GUARD]);
    expect(next.hooks!.Stop).toEqual(file.hooks.Stop);
  });

  it("should replace a guard an earlier version wrote instead of adding a second one", () => {
    // Arrange
    const old = { matcher: "Bash", hooks: [{ type: "command", command: "node .codex/hooks/arcane-hook.mjs pre-tool" }, { type: "command", command: "mine" }] };

    // Act
    const next = withCodexGuard({ hooks: { PreToolUse: [old] } }, true);

    // Assert
    expect(next.hooks!.PreToolUse).toEqual([{ matcher: "Bash", hooks: [{ type: "command", command: "mine" }] }, CODEX_GUARD]);
  });

  it("should take the guard out and drop the event it leaves empty", () => {
    // Act
    const next = withCodexGuard(withCodexGuard({}, true), false);

    // Assert
    expect(next.hooks).toEqual({});
  });
});

describe("the guard for Codex", () => {
  let target: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    target = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-hooks-"));
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    cwdSpy = vi.spyOn(process, "cwd").mockReturnValue(target);
  });

  afterEach(() => {
    logSpy.mockRestore();
    cwdSpy.mockRestore();
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const hooksJson = () => JSON.parse(fs.readFileSync(path.join(target, ".codex", "hooks.json"), "utf-8"));
  const output = () => logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");

  async function install(profile: string): Promise<void> {
    const { installCommand } = await import("../commands/install.js");
    await installCommand(profile, { target, agent: "codex", source: "bundled" });
  }

  it("should wire the guard, write its files and list the profile's hooks beside them", async () => {
    // Act
    await install("core");

    // Assert
    expect(hooksJson().hooks.PreToolUse).toEqual([CODEX_GUARD]);
    for (const file of ["skill-issue-hook.mjs", "arcane-hook.mjs", "guard.mjs", "session-watch.mjs"]) {
      expect(fs.readFileSync(path.join(target, ".codex", "hooks", file))).toEqual(fs.readFileSync(path.join(REPO_ROOT, "hooks", file)));
    }
    expect(Object.keys(codexManifest(target).content_hashes!.hooks).sort()).toEqual(["arcane-hook.mjs", "guard.mjs", "session-watch.mjs", "skill-issue-hook.mjs"]);
    expect(JSON.parse(fs.readFileSync(path.join(target, ".codex", "skill-issue-hooks.json"), "utf-8")).hooks).toContain("guard.sh");
    expect(fs.existsSync(path.join(target, ".codex", "hooks", "guard.sh"))).toBe(false);
    expect(output()).toContain("/hooks");
  });

  it("should keep the user's hooks.json entries and wire the guard once across installs", async () => {
    // Arrange
    fs.mkdirSync(path.join(target, ".codex"), { recursive: true });
    const mine = { matcher: "Bash", hooks: [{ type: "command", command: "my-check" }] };
    fs.writeFileSync(path.join(target, ".codex", "hooks.json"), JSON.stringify({ hooks: { PreToolUse: [mine] } }));

    // Act
    await install("core");
    await install("core");

    // Assert
    expect(hooksJson().hooks.PreToolUse).toEqual([mine, CODEX_GUARD]);
  });

  it("should leave a hooks.json that does not parse and say the guard is not wired", async () => {
    // Arrange
    fs.mkdirSync(path.join(target, ".codex"), { recursive: true });
    fs.writeFileSync(path.join(target, ".codex", "hooks.json"), "{ not json");

    // Act
    await install("core");

    // Assert
    expect(fs.readFileSync(path.join(target, ".codex", "hooks.json"), "utf-8")).toBe("{ not json");
    expect(output()).toContain("the guard is not wired");
  });

  it("should bring a hook file nobody edited up to the source, leave one the user edited and wire the guard again", async () => {
    // Arrange
    await install("core");
    const hook = (file: string) => path.join(target, ".codex", "hooks", file);
    const manifest = codexManifest(target);
    fs.writeFileSync(hook("guard.mjs"), "// old guard\n");
    fs.writeFileSync(hook("session-watch.mjs"), "// my watch\n");
    const hashes = { ...manifest.content_hashes!.hooks, "guard.mjs": createHash("sha256").update("// old guard\n").digest("hex") };
    stampOldVersion(target, { content_hashes: { ...manifest.content_hashes!, hooks: hashes } });
    fs.writeFileSync(path.join(target, ".codex", "hooks.json"), JSON.stringify({ hooks: {} }));
    const { updateTarget } = await import("../commands/update.js");

    // Act
    await updateTarget(target, { source: "bundled" });

    // Assert
    expect(fs.readFileSync(hook("guard.mjs"))).toEqual(fs.readFileSync(path.join(REPO_ROOT, "hooks", "guard.mjs")));
    expect(fs.readFileSync(hook("session-watch.mjs"), "utf-8")).toBe("// my watch\n");
    expect(hooksJson().hooks.PreToolUse).toEqual([CODEX_GUARD]);
  });
});

describe("clean for Codex", () => {
  let target: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    target = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-clean-"));
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    cwdSpy = vi.spyOn(process, "cwd").mockReturnValue(target);
  });

  afterEach(() => {
    logSpy.mockRestore();
    cwdSpy.mockRestore();
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const at = (...parts: string[]) => path.join(target, ...parts);
  const output = () => logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");

  async function install(profile: string): Promise<void> {
    const { installCommand } = await import("../commands/install.js");
    await installCommand(profile, { target, agent: "codex", source: "bundled" });
  }

  async function clean(force = true): Promise<void> {
    const { cleanCommand } = await import("../commands/clean.js");
    await cleanCommand({ force });
  }

  it("should take out everything the install wrote and keep the user's files, hooks and AGENTS.md text", async () => {
    // Arrange
    fs.mkdirSync(at(".codex"), { recursive: true });
    fs.mkdirSync(at(".agents", "skills", "mine"), { recursive: true });
    fs.writeFileSync(at(".agents", "skills", "mine", "SKILL.md"), "my skill\n");
    fs.writeFileSync(at("AGENTS.md"), "# My notes\n");
    const mine = { matcher: "Bash", hooks: [{ type: "command", command: "my-check" }] };
    fs.writeFileSync(at(".codex", "hooks.json"), JSON.stringify({ hooks: { PreToolUse: [mine] } }));
    await install("core");
    const installed = codexManifest(target).installed_skills;

    // Act
    await clean();

    // Assert
    expect(fs.readdirSync(at(".agents", "skills"))).toEqual(["mine"]);
    expect(fs.readFileSync(at("AGENTS.md"), "utf-8")).toBe("# My notes\n");
    expect(JSON.parse(fs.readFileSync(at(".codex", "hooks.json"), "utf-8")).hooks).toEqual({ PreToolUse: [mine] });
    expect(fs.readdirSync(at(".codex")).sort()).toEqual([".skill-issue-trash", "hooks.json"]);
    expect(fs.existsSync(at(".codex", ".skill-issue-trash", "skills", installed[0], "SKILL.md"))).toBe(true);
    expect(fs.existsSync(at(".claude"))).toBe(false);
  });

  it("should delete hooks.json, AGENTS.md and .agents when only skill-issue wrote them", async () => {
    // Arrange
    await install("core");

    // Act
    await clean();

    // Assert
    expect(fs.existsSync(at(".codex", "hooks.json"))).toBe(false);
    expect(fs.existsSync(at("AGENTS.md"))).toBe(false);
    expect(fs.existsSync(at(".agents"))).toBe(false);
    expect(fs.readdirSync(at(".codex"))).toEqual([".skill-issue-trash"]);
  });

  it("should touch nothing without --force", async () => {
    // Arrange
    await install("core");
    const before = filesUnder(target).sort();

    // Act
    await clean(false);

    // Assert
    expect(filesUnder(target).sort()).toEqual(before);
    expect(output()).toContain("Codex:");
  });

  it("should leave a hooks.json that does not parse and say the guard is still in it", async () => {
    // Arrange
    await install("core");
    fs.writeFileSync(at(".codex", "hooks.json"), "{ not json");

    // Act
    await clean();

    // Assert
    expect(fs.readFileSync(at(".codex", "hooks.json"), "utf-8")).toBe("{ not json");
    expect(fs.existsSync(at(".codex", "skill-issue-manifest.json"))).toBe(false);
    expect(output()).toContain("by hand");
  });

  it("should clean a Claude Code install and a Codex install in the same project", async () => {
    // Arrange
    await install("core");
    const { installCommand } = await import("../commands/install.js");
    await installCommand("core", { target, source: "bundled" });

    // Act
    await clean();

    // Assert
    expect(fs.existsSync(at(".claude"))).toBe(false);
    expect(fs.existsSync(at(".codex", "skill-issue-manifest.json"))).toBe(false);
    expect(fs.existsSync(at(".agents"))).toBe(false);
  });
});
