import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { getPackageRoot } from "../utils.js";
import { antigravityAgent, antigravityRule, ANTIGRAVITY_GUARD } from "../targets/antigravity.js";

const HOOK = path.join(getPackageRoot(), "hooks", "skill-issue-hook.mjs");

describe("antigravityRule and antigravityAgent", () => {
  it("should turn paths: into a glob trigger and leave the rest always on", () => {
    const scoped = antigravityRule('---\npaths:\n  - "src/api/**"\n  - "*.go"\n---\n\nSee .claude/docs/a.md\n');
    expect(scoped).toBe('---\ntrigger: glob\nglobs: "src/api/**, *.go"\n---\n\nSee .agents/docs/a.md\n');
    expect(antigravityRule("# R\n")).toBe("---\ntrigger: always_on\n---\n\n# R\n");
  });

  it("should keep the name and description, map the model and drop tools", () => {
    const text = antigravityAgent("---\nname: a\ndescription: d\nmodel: opus\ntools: Read\n---\nDo it.\n", "a");
    expect(text).toBe('---\nname: a\ndescription: "d"\nmodel: pro\n---\n\nDo it.\n');
    expect(antigravityAgent("---\nname: a\n---\nDo it.\n", "a")).toBeNull();
  });
});

describe("the guard for Antigravity", () => {
  /** Run the hook as installed in a project, with the agent started in `from`. */
  const run = (stdin: string, from = ".", host = "--antigravity") => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-agy-guard-"));
    const hooks = path.join(project, ".agents", "hooks");
    fs.cpSync(path.join(getPackageRoot(), "hooks"), hooks, { recursive: true });
    fs.mkdirSync(path.join(project, from), { recursive: true });
    const slashed = (p: string) => p.replace(/\\/g, "/");
    const result = spawnSync("node", [path.join(hooks, "skill-issue-hook.mjs"), "pre-tool", host], {
      input: stdin.replaceAll("CWD", slashed(path.join(project, from))).replaceAll("ROOT", slashed(project)),
      encoding: "utf-8",
    });
    fs.rmSync(project, { recursive: true, force: true });
    expect(result.status).toBe(0);
    const out = result.stdout.trim() ? JSON.parse(result.stdout) : null;
    return (out?.decision ?? out?.hookSpecificOutput.permissionDecision ?? null) as string | null;
  };
  const call = (name: string, args: object, from?: string) => run(JSON.stringify({ cwd: "CWD", toolCall: { name, args } }), from);

  it("should protect the whole project when the agent was started in a subfolder", () => {
    expect(call("write_file", { Path: "ROOT/.env" }, "sub")).toBe("deny");
    expect(call("edit_file", { Path: "../.env" }, "sub")).toBe("deny");
    expect(call("write_file", { Path: "ROOT/.github/workflows/x.yml" }, "sub")).toBe("force_ask");
    const patch = { cwd: "CWD", tool_name: "apply_patch", tool_input: { command: "*** Add File: ../.env\n" } };
    expect(run(JSON.stringify(patch), "sub", "--codex")).toBe("deny");
  });

  it("should deny, force the question or stay silent as the call deserves", () => {
    expect(call("run_command", { CommandLine: "git push --force" })).toBe("deny");
    expect(call("run_command", { CommandLine: "git stash drop" })).toBe("force_ask");
    expect(call("run_command", { CommandLine: "git status" })).toBeNull();
    expect(call("write_file", { Path: "CWD/.env", Content: "A=1" })).toBe("deny");
    expect(call("edit_file", { Path: "CWD/src/a.ts" })).toBeNull();
  });

  it("should deny when it cannot read the call", () => {
    expect(run("not json")).toBe("deny");
  });
});

describe("install --agent antigravity", () => {
  let target: string;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    target = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-agy-test-"));
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(process, "cwd").mockReturnValue(target);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const at = (...parts: string[]) => path.join(target, ...parts);
  const read = (...parts: string[]) => fs.readFileSync(at(...parts), "utf-8");
  const output = () => logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");

  async function install(agent: string, profile = "core+backend-go"): Promise<void> {
    const { installCommand } = await import("../commands/install.js");
    await installCommand(profile, { target, agent, source: "bundled" });
  }

  async function clean(): Promise<void> {
    const { cleanCommand } = await import("../commands/clean.js");
    await cleanCommand({ force: true });
  }

  it("should write rules, agents, skills and the guard under .agents and leave AGENTS.md alone", async () => {
    await install("antigravity");

    expect(read(".agents", "rules", "verification.md")).toMatch(/^---\ntrigger: always_on\n---/);
    expect(read(".agents", "rules", "backend-code.md")).toMatch(/^---\ntrigger: glob\nglobs: "/);
    expect(fs.readdirSync(at(".agents", "skills")).length).toBeGreaterThan(5);
    expect(fs.readdirSync(at(".agents", "agents")).every((f) => f.endsWith(".md"))).toBe(true);
    expect(JSON.parse(read(".agents", "hooks.json"))["skill-issue-guard"]).toEqual(ANTIGRAVITY_GUARD);
    expect(fs.existsSync(at("AGENTS.md"))).toBe(false);
    expect(fs.existsSync(at(".codex"))).toBe(false);
  });

  it("should keep the user's hooks and rules through a clean", async () => {
    fs.mkdirSync(at(".agents", "rules"), { recursive: true });
    fs.writeFileSync(at(".agents", "rules", "mine.md"), "mine");
    fs.writeFileSync(at(".agents", "hooks.json"), JSON.stringify({ mine: {} }));
    await install("antigravity");

    await clean();

    expect(fs.readdirSync(at(".agents", "rules"))).toEqual(["mine.md"]);
    expect(JSON.parse(read(".agents", "hooks.json"))).toEqual({ mine: {} });
    expect(fs.existsSync(at(".agents", "skills"))).toBe(false);
  });

  it("should write the same skills and docs as Codex, and keep them while either install names them", async () => {
    await install("codex");
    const skill = read(".agents", "skills", "commit", "SKILL.md");
    await install("antigravity");

    expect(read(".agents", "skills", "commit", "SKILL.md")).toBe(skill);
    expect(fs.existsSync(at(".agents", ".skill-issue-trash", "skills"))).toBe(false);

    const { antigravityTarget } = await import("../targets/antigravity.js");
    const { readManifest } = await import("../manifest.js");
    antigravityTarget.clean(target, readManifest(target, antigravityTarget)!.content_hashes!);

    expect(read(".agents", "skills", "commit", "SKILL.md")).toBe(skill);
  });

  it("should drop a shared skill from both installs once the source no longer ships it", async () => {
    await install("codex", "core");
    await install("antigravity", "core");
    fs.mkdirSync(at(".agents", "skills", "old"));
    fs.writeFileSync(at(".agents", "skills", "old", "SKILL.md"), "old");
    const { computeContentHashes } = await import("../content-hash.js");
    const hash = computeContentHashes(at(".agents")).skills.old;
    for (const dir of [".codex", ".agents"]) {
      const manifest = JSON.parse(read(dir, "skill-issue-manifest.json"));
      manifest.content_hashes.skills.old = hash;
      fs.writeFileSync(at(dir, "skill-issue-manifest.json"), JSON.stringify(manifest));
    }

    const { updateCommand } = await import("../commands/update.js");
    await updateCommand({ here: true, force: true, source: "bundled" });

    expect(fs.existsSync(at(".agents", "skills", "old"))).toBe(false);
  });

  /** A Codex install as the released CLI left it: docs in .codex, skills naming them there. */
  async function releasedCodexInstall(): Promise<{ doc: string; skill: string }> {
    await install("codex", "core+agile");
    fs.renameSync(at(".agents", "docs"), at(".codex", "docs"));
    const skill = path.join(".agents", "skills", "reverse-document", "SKILL.md");
    fs.writeFileSync(at(skill), read(skill).replaceAll(".agents/docs/", ".codex/docs/"));
    const manifest = JSON.parse(read(".codex", "skill-issue-manifest.json"));
    const { computeContentHashes } = await import("../content-hash.js");
    manifest.content_hashes.skills["reverse-document"] = computeContentHashes(at(".agents")).skills["reverse-document"];
    fs.writeFileSync(at(".codex", "skill-issue-manifest.json"), JSON.stringify(manifest));
    return { doc: Object.keys(manifest.content_hashes.docs)[0], skill };
  }

  it("should rewrite the skills that named the old docs folder when remove moves it", async () => {
    const { skill } = await releasedCodexInstall();

    const { removeCommand } = await import("../commands/remove.js");
    await removeCommand(["commit-that-is-not-installed"], { source: "bundled" });

    expect(read(skill)).toContain(".agents/docs/");
    expect(read(skill)).not.toContain(".codex/docs/");
  });

  it("should keep an edited old doc when Antigravity already wrote the same one", async () => {
    const { doc } = await releasedCodexInstall();
    fs.appendFileSync(at(".codex", "docs", doc), "\nmine\n");
    await install("antigravity", "core+agile");

    await install("codex", "core+agile");

    expect(fs.existsSync(at(".codex", "docs"))).toBe(false);
    const kept = [read(".agents", "docs", doc), read(".codex", ".skill-issue-trash", "docs", doc)];
    expect(kept.some((text) => text.includes("mine"))).toBe(true);

    const { updateCommand } = await import("../commands/update.js");
    fs.appendFileSync(at(".agents", "docs", doc), "\nstill mine\n");
    await updateCommand({ here: true, force: false, source: "bundled" });
    expect(read(".agents", "docs", doc)).toContain("still mine");
  });

  it("should move an edited doc over the copy Antigravity wrote, on update", async () => {
    const { doc } = await releasedCodexInstall();
    fs.appendFileSync(at(".codex", "docs", doc), "\nmine\n");
    await install("antigravity", "core+agile");
    const { codexTarget } = await import("../targets/codex.js");
    const { readManifest } = await import("../manifest.js");

    codexTarget.migrate!(target, readManifest(target, codexTarget)!.content_hashes!);

    expect(read(".agents", "docs", doc)).toContain("mine");
  });

  it("should move the docs an earlier Codex install left in .codex", async () => {
    await install("codex", "core+agile");
    const docs = fs.readdirSync(at(".agents", "docs"));
    fs.renameSync(at(".agents", "docs"), at(".codex", "docs"));

    await install("codex", "core+agile");

    expect(fs.readdirSync(at(".agents", "docs"))).toEqual(docs);
    expect(fs.existsSync(at(".codex", "docs"))).toBe(false);
    expect(output()).toContain("Installation complete");
  });
});
