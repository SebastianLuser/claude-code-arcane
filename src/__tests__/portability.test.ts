import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPackageRoot } from "../utils.js";
import { listProfiles, mergeProfiles } from "../profiles.js";
import { listSkills } from "../skills-catalog.js";
import {
  CODEX_LIMITS,
  FALLBACK,
  SUPPORT_OF,
  agentFindings,
  frontmatter,
  levels,
  profileReport,
  readSkill,
  ruleFindings,
  shippedAgents,
  skillFindings,
  type Finding,
  type ProfileReport,
} from "../portability.js";

/**
 * The portability report answers "what would this content lose outside Claude Code",
 * and its numbers decide what the Codex installer has to build. A classifier that
 * misses a case does not fail anywhere: it prints a smaller number. So each rule has a
 * small case here, and the real content is counted a second way, without the classifier.
 */

const ROOT = getPackageRoot();

function skill(head: string, text = "Do the thing.\n", files: Array<{ path: string; text: string }> = []) {
  return { skillMd: `---\nname: sample\ndescription: A sample skill.\n${head}---\n\n${text}`, files };
}

const codes = (found: Finding[]) => found.map((f) => f.code);

describe("skillFindings", () => {
  it("should find nothing when the skill uses only what every agent reads", () => {
    // Arrange
    const plain = skill("allowed-tools: Read, Grep, Bash\nargument-hint: \"[file]\"\n");

    // Act
    const found = skillFindings(plain);

    // Assert
    expect(found).toEqual([]);
  });

  it("should report the forked context and name the agent when the skill runs in one", () => {
    // Arrange
    const forked = skill("context: fork\nagent: qa-lead\n");

    // Act
    const found = skillFindings(forked);

    // Assert
    expect(codes(found)).toEqual(["forked-context"]);
    expect(found[0].support).toBe("degraded");
    expect(found[0].detail).toContain("the agent qa-lead");
  });

  it.each([
    ["the question tool", "AskUserQuestion", "lists AskUserQuestion in allowed-tools and nothing it says uses it"],
    ["the Task tool", "Task", "lists Task in allowed-tools and nothing it says uses it"],
    ["both", "Agent, AskUserQuestion", "lists AskUserQuestion, Agent in allowed-tools and nothing it says uses them"],
  ])("should note it without a loss when the skill only declares %s", (_what, tools, detail) => {
    // Arrange: allowed-tools is not read elsewhere, and nothing in the text depends on the tool
    const declared = skill(`allowed-tools: Read, Write, ${tools}\n`);

    // Act
    const found = skillFindings(declared);

    // Assert
    expect(found).toEqual([{ code: "tool-declared", support: "noted", detail }]);
  });

  it("should report the loss alone when the skill declares a tool and its instructions use it", () => {
    // Arrange
    const asking = skill("allowed-tools: AskUserQuestion, Task\n", "Confirm with AskUserQuestion, then start a subagent.\n");

    // Act
    const found = skillFindings(asking);

    // Assert
    expect(codes(found)).toEqual(["ask-user-question", "subagent-call"]);
  });

  it("should report no loss for a section that says what to do without the tool", () => {
    // Arrange
    const handled = skill(
      "allowed-tools: AskUserQuestion, Task\n",
      `## Confirm\n\n${FALLBACK.ask}\n\nConfirm with AskUserQuestion.\n\n## Review\n\n${FALLBACK.subagent}\n\nStart a subagent to review.\n`,
    );

    // Act
    const found = skillFindings(handled);

    // Assert
    expect(found).toEqual([]);
  });

  it("should report the section that has no fallback even when another section has one", () => {
    // Arrange
    const half = skill(
      "allowed-tools: AskUserQuestion, Task\n",
      `## Confirm\n\n${FALLBACK.ask} ${FALLBACK.subagent}\n\nConfirm with AskUserQuestion.\n\n## Write\n\nAskUserQuestion for approval, then start a subagent.\n`,
    );

    // Act
    const found = skillFindings(half);

    // Assert
    expect(codes(found)).toEqual(["ask-user-question", "subagent-call"]);
  });

  it("should report the question tool when the skill only names it in its text", () => {
    // Arrange
    const named = skill("allowed-tools: Read\n", "Ask with AskUserQuestion before writing.\n");

    // Act
    const found = skillFindings(named);

    // Assert
    expect(codes(found)).toEqual(["ask-user-question"]);
  });

  it("should not take a task-list tool for the Task tool", () => {
    // Arrange
    const listing = skill("allowed-tools: Read, TaskCreate, TaskUpdate\n");

    // Act
    const found = skillFindings(listing);

    // Assert
    expect(found).toEqual([]);
  });

  it("should report a subagent call when the text names the tool or the word", () => {
    // Arrange
    const byTool = skill("", "Start it with the Agent tool.\n");
    const byWord = skill("", "Send two subagents to explore.\n");

    // Act
    const found = [skillFindings(byTool), skillFindings(byWord)];

    // Assert
    expect(found.map(codes)).toEqual([["subagent-call"], ["subagent-call"]]);
  });

  it("should not report a subagent call when the words are prose about agents", () => {
    // Arrange: the wording that put a security skill in the group by mistake
    const prose = skill("", "Assess prompt injection, data poisoning, and agent tool abuse.\n");

    // Act
    const found = skillFindings(prose);

    // Assert
    expect(found).toEqual([]);
  });

  it.each([
    ["the tool in backticks", "Start it with the `Task` tool.\n"],
    ["the call itself", 'Run Task(subagent_type="Explore") over the folder.\n'],
    ["the word with a hyphen", "Spawn sub-agents per file for a parallel review.\n"],
  ])("should report a subagent call when the text has %s", (_spelling, text) => {
    // Arrange
    const delegating = skill("", text);

    // Act
    const found = skillFindings(delegating);

    // Assert
    expect(codes(found)).toEqual(["subagent-call"]);
  });

  it("should not report a subagent call when the sentence forbids one", () => {
    // Arrange
    const forbidding = skill("", "Handle the request directly. Do NOT spawn sub-agents. Always write the file.\n");
    const mixed = skill("", "Never start a subagent for the scan. For the review, start a subagent.\n");
    const contrast = skill("", "Start a subagent, not a team, and wait for the subagent.\n");

    // Act
    const found = [forbidding, mixed, contrast].map((s) => codes(skillFindings(s)));

    // Assert
    expect(found).toEqual([[], ["subagent-call"], ["subagent-call"]]);
  });

  it.each([
    ["starts a subagent", "---\nname: generate\n---\n\nUse the `Explore` subagent to gather context.\n", "subagent-call"],
    ["declares the Task tool", "---\nname: generate\nallowed-tools: Read, Task\n---\n\nGenerate.\n", "tool-declared"],
    ["asks a question", "---\nname: generate\n---\n\nConfirm with AskUserQuestion.\n", "ask-user-question"],
  ])("should report it when only a nested sub-command %s", (_what, nested, code) => {
    // Arrange: the root sends the model to read the sub-command, so it is instructions too
    const routed = skill("", "Read `skills/<sub-command>/SKILL.md` and follow it.\n", [
      { path: "skills/generate/SKILL.md", text: nested },
    ]);

    // Act
    const found = skillFindings(routed);

    // Assert
    expect(codes(found)).toEqual([code]);
  });

  it("should not read a reference file as instructions", () => {
    // Arrange: a spec table that lists the word is not a skill that starts one
    const documented = skill("", "Do the thing.\n", [
      { path: "references/frontmatter-spec.md", text: "| context | fork runs the skill in a subagent |\nAskUserQuestion\n" },
    ]);

    // Act
    const found = skillFindings(documented);

    // Assert
    expect(found).toEqual([]);
  });

  it("should report a subagent call when the skill sends work to an agent that ships", () => {
    // Arrange
    const delegating = skill("", "For the schema, consult the `sql-specialist` agent.\n");
    const agents = new Set(["sql-specialist"]);

    // Act
    const found = [skillFindings(delegating, agents), skillFindings(delegating, new Set(["other"]))];

    // Assert
    expect(codes(found[0])).toEqual(["subagent-call"]);
    expect(found[0][0].detail).toContain("sends work to the agent sql-specialist");
    expect(found[1]).toEqual([]);
  });

  it("should report a subagent call when a table names an agent that ships and no other word says so", () => {
    // Arrange
    const router = skill("", "| `sql-specialist` | Is the schema sound? | `/run-migrations` |\n");

    // Act
    const found = skillFindings(router, new Set(["sql-specialist"]));

    // Assert
    expect(found.map((f) => f.detail)).toEqual(["sends work to the agent sql-specialist with Claude Code's tool"]);
  });

  it("should read an agent named in a reference file only when the skill declares the tool", () => {
    // Arrange
    const gates = [{ path: "references/gates.md", text: "Full mode: `qa-lead` reviews the coverage.\n" }];
    const declaring = skill("allowed-tools: Read, Task\n", "Read references/gates.md.\n", gates);
    const silent = skill("allowed-tools: Read\n", "Read references/gates.md.\n", gates);

    // Act
    const found = [declaring, silent].map((s) => codes(skillFindings(s, new Set(["qa-lead"]))));

    // Assert
    expect(found).toEqual([["subagent-call"], []]);
  });

  it.each([
    ["spawn", "Spawn the engine specialist for a second opinion.\n"],
    ["agents in parallel", "## Phase 2 (agents in parallel)\n"],
    ["use agents", "If auditing against code: use agents to explore it.\n"],
  ])("should take %s for a delegation only when the skill declares the tool", (_wording, text) => {
    // Arrange: the same words in a skill without the tool are about something else
    const declaring = skill("allowed-tools: Read, Task\n", text);
    const silent = skill("allowed-tools: Read\n", text);

    // Act
    const found = [declaring, silent].map((s) => codes(skillFindings(s)));

    // Assert
    expect(found).toEqual([["subagent-call"], []]);
  });

  it("should report a subagent call when a table names an agent that ships in parentheses", () => {
    // Arrange
    const gate = skill("", "| TD-ADR (technical-director) | `full` mode only |\n");

    // Act
    const found = skillFindings(gate, new Set(["technical-director"]));

    // Assert
    expect(found.map((f) => f.detail)).toEqual(["sends work to the agent technical-director with Claude Code's tool"]);
  });

  it.each([
    ["the arguments placeholder", "Review the file in $ARGUMENTS.\n", "argument-placeholder"],
    ["an injected command", "Recent commits: !`git log --oneline -5`\n", "command-injection"],
  ])("should report %s as a loss", (_what, text, code) => {
    // Arrange
    const templated = skill("", text);

    // Act
    const found = skillFindings(templated);

    // Assert
    expect(codes(found)).toEqual([code]);
    expect(found[0].support).toBe("degraded");
  });

  it("should not take a positional dollar or a bang before plain text for a template", () => {
    // Arrange: SQL parameters, money, emphasis and a bang with no closing backtick on its line
    const prose = skill("", "SELECT * FROM t WHERE id = $1; a $1M deal! `code` stays code.\nType !`\nthen `x`.\n");

    // Act
    const found = skillFindings(prose);

    // Assert
    expect(found).toEqual([]);
  });

  it("should call a skill that names the instructions file rewritable", () => {
    // Arrange
    const naming = skill("", "Add the rule to CLAUDE.md.\n");
    const lookalike = skill("", "Read MY-CLAUDE.md and NOTCLAUDE.md.\n");

    // Act
    const found = [naming, lookalike].map((s) => codes(skillFindings(s)));

    // Assert
    expect(found).toEqual([["claude-path"], []]);
  });

  it("should call a Claude path in Markdown rewritable and one in code not working", () => {
    // Arrange
    const withPaths = skill("", "Read .claude/docs/guide.md first.\n", [
      { path: "references/setup.md", text: "Copy it to .claude/skills/sample/." },
      { path: "scripts/run.py", text: "ROOT = '.claude/state'" },
      { path: "scripts/clean.py", text: "print('nothing here')" },
    ]);

    // Act
    const found = skillFindings(withPaths);

    // Assert
    expect(found).toEqual([
      {
        code: "claude-path",
        support: "translated",
        detail: "names .claude or CLAUDE.md in SKILL.md, references/setup.md; the installer can rewrite Markdown",
      },
      {
        code: "claude-path-in-code",
        support: "unsupported",
        detail: ".claude is written into scripts/run.py; rewriting Markdown does not reach it",
      },
    ]);
  });

  it.each([
    ["a pathlib segment", 'state = Path.home() / ".claude" / "state"'],
    ["an argument of join", 'root = os.path.join(cwd, ".claude", "skills")'],
    ["a Windows path", 'root = ".claude\\\\state"'],
    ["the folder alone", "const dir = `.claude`;"],
  ])("should find the folder in code when it is written as %s", (_spelling, line) => {
    // Arrange
    const scripted = skill("", "Do the thing.\n", [{ path: "scripts/run.py", text: `${line}\n` }]);

    // Act
    const found = skillFindings(scripted);

    // Assert
    expect(codes(found)).toEqual(["claude-path-in-code"]);
  });

  it("should find the folder when it ends a sentence", () => {
    // Arrange
    const named = skill("", "Everything it writes lives in .claude.\n");

    // Act
    const found = skillFindings(named);

    // Assert
    expect(codes(found)).toEqual(["claude-path"]);
  });

  it.each([".claude-plugin/plugin.json", ".claudeignore", "docs.claude.ai", "my.claude", ".claude.json", ".claude.bak/skills"])(
    "should not take %s for the folder",
    (lookalike) => {
      // Arrange
      const scripted = skill("", `See ${lookalike}.\n`, [{ path: "scripts/run.py", text: `x = "${lookalike}"\n` }]);

      // Act
      const found = skillFindings(scripted);

      // Assert
      expect(found).toEqual([]);
    },
  );

  it("should report a skill that ships its own hooks", () => {
    // Arrange
    const hooked = skill("", "Do the thing.\n", [{ path: "hooks/hooks.json", text: "{}" }]);

    // Act
    const found = skillFindings(hooked);

    // Assert
    expect(codes(found)).toEqual(["skill-hooks"]);
    expect(found[0].support).toBe("unsupported");
  });

  it("should report a name too long to load, a missing description and an ignored model", () => {
    // Arrange
    const long = "n".repeat(CODEX_LIMITS.skillNameChars + 1);
    const broken = { skillMd: `---\nname: ${long}\ndescription: ""\nmodel: opus\n---\n\nText.\n`, files: [] };

    // Act
    const found = skillFindings(broken);

    // Assert
    expect(codes(found)).toEqual(["name-too-long", "no-description", "model-ignored"]);
    expect(found.slice(0, 2).map((f) => f.support)).toEqual(["unsupported", "unsupported"]);
  });

  it("should report a description that gets cut when it passes the limit by one", () => {
    // Arrange
    const atLimit = "d".repeat(CODEX_LIMITS.descriptionChars);
    const fits = { skillMd: `---\nname: sample\ndescription: ${atLimit}\n---\n\nText.\n`, files: [] };
    const cut = { skillMd: `---\nname: sample\ndescription: ${atLimit}d\n---\n\nText.\n`, files: [] };

    // Act
    const found = [skillFindings(fits), skillFindings(cut)];

    // Assert
    expect(found[0]).toEqual([]);
    expect(codes(found[1])).toEqual(["description-cut"]);
  });
});

describe("agentFindings", () => {
  it("should report every field Codex drops and nothing else", () => {
    // Arrange
    const agent = [
      "---",
      "name: qa-lead",
      "description: Leads QA.",
      "tools: Read, Grep",
      "disallowedTools: Bash",
      "permissionMode: default",
      "memory: project",
      "skills: [testing]",
      "maxTurns: 20",
      "model: sonnet",
      "---",
      "",
      "You lead QA.",
    ].join("\n");

    // Act
    const found = agentFindings(agent);

    // Assert
    expect(codes(found)).toEqual([
      "tool-denylist",
      "tool-allowlist",
      "permission-mode",
      "agent-memory",
      "preloaded-skills",
      "max-turns",
      "model-alias",
    ]);
    expect(new Set(found.map((f) => f.support))).toEqual(new Set(["degraded"]));
  });

  it("should find nothing when the agent has a name, a description and a full model id", () => {
    // Arrange
    const agent = "---\nname: helper\ndescription: Helps.\nmodel: claude-opus-5-5\n---\n\nYou help.\n";

    // Act
    const found = agentFindings(agent);

    // Assert
    expect(found).toEqual([]);
  });

  it("should call an agent rewritable when its instructions name the folder", () => {
    // Arrange
    const agent = "---\nname: helper\ndescription: Helps.\n---\n\nRead .claude/docs/lore.md first.\n";

    // Act
    const found = agentFindings(agent);

    // Assert
    expect(found.map((f) => [f.code, f.support])).toEqual([["claude-path", "translated"]]);
  });
});

describe("ruleFindings", () => {
  it("should report a rule scoped by path and pass one that is always on", () => {
    // Arrange
    const scoped = '---\npaths:\n  - "src/**/*.ts"\n---\n\n# Rule\n';
    const alwaysOn = "# Rule\n\nAlways apply.\n";

    // Act
    const found = [ruleFindings(scoped), ruleFindings(alwaysOn)];

    // Assert
    expect(codes(found[0])).toEqual(["path-scoped"]);
    expect(found[0][0].support).toBe("unsupported");
    expect(found[1]).toEqual([]);
  });

  it("should call an always-on rule rewritable when its text names the folder", () => {
    // Arrange
    const rule = "# Rule\n\nCheck `.claude/skills/<name>/` first.\n";

    // Act
    const found = ruleFindings(rule);

    // Assert
    expect(found.map((f) => [f.code, f.support])).toEqual([["claude-path", "translated"]]);
  });
});

describe("frontmatter", () => {
  it("should be empty when there is no block or the block is not valid YAML", () => {
    // Arrange
    const none = "# Title\n\nText.\n";
    const invalid = "---\nname: [unclosed\n---\n\nText.\n";

    // Act
    const parsed = [frontmatter(none), frontmatter(invalid)];

    // Assert
    expect(parsed).toEqual([{}, {}]);
  });
});

describe("levels", () => {
  it("should count each piece once, at its worst finding", () => {
    // Arrange: `both` is rewritable and not working; it counts as not working only
    const piece = (name: string) => ({ name, detail: "" });
    const report: ProfileReport = {
      profile: "sample",
      loaded: ["core", "sample"],
      totals: { skills: 5, agents: 0, alwaysOnRules: 0, pathScopedRules: 0 },
      findings: {
        skills: {
          "claude-path": [piece("both"), piece("rewritten")],
          "claude-path-in-code": [piece("both")],
          "ask-user-question": [piece("asks"), piece("rewritten")],
        },
        agents: {},
        rules: {},
      },
      catalogChars: 0,
      instructionsBytes: 0,
      toTranslate: { hooks: 0, permissionRules: 0 },
      omitted: [],
    };

    // Act
    const count = levels(report, "skills");

    // Assert
    expect(count).toEqual({ unsupported: 1, degraded: 2, translated: 0, clean: 2 });
  });

  it("should count a piece that is only noted as it is", () => {
    // Arrange
    const report = {
      totals: { skills: 2, agents: 0, alwaysOnRules: 0, pathScopedRules: 0 },
      findings: { skills: { "tool-declared": [{ name: "declares", detail: "" }] }, agents: {}, rules: {} },
    } as unknown as ProfileReport;

    // Act
    const count = levels(report, "skills");

    // Assert
    expect(count).toEqual({ unsupported: 0, degraded: 0, translated: 0, clean: 2 });
  });
});

describe("profileReport", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-portability-"));
    const write = (rel: string, text: string) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
    };
    write("profiles/core.yaml", "name: core\nskills: []\n");
    write("profiles/team.yaml", "name: team\nskills: [plan]\nagents:\n  - quality\n  - quality/qa-lead\nrules:\n  universal: [style, scoped]\n");
    write("skills/plan/SKILL.md", "---\nname: plan\ndescription: Plans work.\n---\n\nAsk the `qa-lead` agent to review.\n");
    write("agents/quality/qa-lead.md", "---\nname: qa-lead\ndescription: Leads QA.\ndisallowedTools: Bash\n---\n\nLead.\n");
    write("agents/quality/tester.md", "---\nname: tester\ndescription: Tests.\n---\n\nTest.\n");
    write("rules/style.md", "# Style\n\nKeep `.claude/rules/` tidy.\n");
    write("rules/scoped.md", '---\npaths:\n  - "src/**"\n---\n\n# Scoped\n');
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  it("should count an agent once when a profile lists its division and the agent itself", () => {
    // Act
    const report = profileReport(root, ["team"]);

    // Assert
    expect(report.totals.agents).toBe(2);
    expect(report.findings.agents["tool-denylist"]).toEqual([
      { name: "quality/qa-lead", detail: "disallowedTools is dropped: the agent can use tools it is forbidden here" },
    ]);
    expect(levels(report, "agents")).toEqual({ unsupported: 0, degraded: 1, translated: 0, clean: 1 });
  });

  it("should keep the reason of each piece and measure the rules that are always on", () => {
    // Act
    const report = profileReport(root, ["team"]);

    // Assert
    expect(report.findings.skills["subagent-call"]).toEqual([
      { name: "plan", detail: "sends work to the agent qa-lead with Claude Code's tool" },
    ]);
    expect(report.totals).toEqual({ skills: 1, agents: 2, alwaysOnRules: 1, pathScopedRules: 1 });
    expect(levels(report, "rules")).toEqual({ unsupported: 1, degraded: 0, translated: 1, clean: 0 });
    expect(report.instructionsBytes).toBe(Buffer.byteLength("# Style\n\nKeep `.claude/rules/` tidy.\n"));
    expect(report.catalogChars).toBe("plan".length + "Plans work.".length);
  });

  it("should count two rules when a game rule has the name of a universal one", () => {
    // Arrange
    fs.writeFileSync(
      path.join(root, "profiles", "game.yaml"),
      "name: game\nskills: []\nrules:\n  universal: [style]\n  gamedev: [style]\n",
    );
    fs.mkdirSync(path.join(root, "rules", "gamedev"));
    fs.writeFileSync(path.join(root, "rules", "gamedev", "style.md"), "# Game style\n\nKeep `.claude/rules/` tidy.\n");

    // Act
    const report = profileReport(root, ["game"]);

    // Assert
    expect(report.findings.rules["claude-path"]!.map((piece) => piece.name)).toEqual(["style", "gamedev/style"]);
    expect(levels(report, "rules")).toEqual({ unsupported: 0, degraded: 0, translated: 2, clean: 0 });
  });
});

/**
 * Skills that do not work outside Claude Code as shipped, with the reason.
 *
 * This list only shrinks. A skill lands here when code it ships names Claude Code's
 * folder or its hook format, which no rewrite of Markdown at install time can fix. A new
 * entry is a failing test: write the path so it comes from the environment, or keep the
 * skill out of the profiles other agents get. Remove an entry when its skill is fixed.
 */
const KNOWN_UNSUPPORTED: ReadonlySet<string> = new Set([
  "career-registry: claude-path-in-code",
  "freelance-scan: claude-path-in-code",
  "job-scrape: claude-path-in-code",
  "second-brain: claude-path-in-code",
  "second-brain: skill-hooks",
  "worktree-isolation: claude-path-in-code",
]);

describe("the shipped content", () => {
  const skillNames = fs
    .readdirSync(path.join(ROOT, "skills"))
    .filter((name) => fs.existsSync(path.join(ROOT, "skills", name, "SKILL.md")));
  const agentNames = shippedAgents(ROOT);
  const skillsFound = new Map(
    skillNames.map((name) => [name, skillFindings(readSkill(path.join(ROOT, "skills", name)), agentNames)]),
  );
  const withCode = (code: string) => skillNames.filter((name) => skillsFound.get(name)!.some((f) => f.code === code));
  /** The same skills with every fallback sentence taken out: what the classifier still has to detect. */
  const strip = (text: string) => text.replaceAll(FALLBACK.ask, "").replaceAll(FALLBACK.subagent, "");
  const foundBare = new Map(
    skillNames.map((name) => {
      const skill = readSkill(path.join(ROOT, "skills", name));
      const bare = { skillMd: strip(skill.skillMd), files: skill.files.map((f) => ({ ...f, text: strip(f.text) })) };
      return [name, skillFindings(bare, agentNames)];
    }),
  );
  const withCodeBare = (code: string) => skillNames.filter((name) => foundBare.get(name)!.some((f) => f.code === code));
  /** `text` without the sections that hold `sentence`, cut at each line that starts a heading. */
  const outsideFallback = (text: string, sentence: string) => {
    const sections: string[][] = [[]];
    for (const line of text.split("\n")) {
      if (/^#+ /.test(line)) sections.push([]);
      sections[sections.length - 1].push(line);
    }
    return sections.filter((lines) => !lines.join("\n").includes(sentence)).map((lines) => lines.join("\n")).join("\n");
  };
  const skillFile = (name: string) => path.join(ROOT, "skills", name, "SKILL.md");
  const read = (file: string) => fs.readFileSync(file, "utf-8");
  const agentFiles = (fs.readdirSync(path.join(ROOT, "agents"), { recursive: true }) as string[])
    .filter((rel) => rel.endsWith(".md"))
    .map((rel) => path.join(ROOT, "agents", rel));
  const ruleFiles = (fs.readdirSync(path.join(ROOT, "rules"), { recursive: true }) as string[])
    .filter((rel) => rel.endsWith(".md"))
    .map((rel) => path.join(ROOT, "rules", rel));

  /** Files whose frontmatter has `key`, found with a line pattern instead of the classifier. */
  function withKey(files: string[], key: RegExp): string[] {
    return files.filter((file) => {
      const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(read(file));
      return block !== null && key.test(block[1]);
    });
  }

  /** The folder by name, found with string operations instead of the classifier's pattern. */
  function namesFolder(text: string): boolean {
    const lookalikes = [".claude-plugin", ".claudeignore", ".claude.json", ".claude.bak"];
    return lookalikes.reduce((rest, name) => rest.replaceAll(name, ""), text).includes(".claude");
  }

  /** The root SKILL.md and the sub-commands under `skills/`, each cut by lines into frontmatter and text. */
  function instructionFiles(name: string): Array<{ head: string; text: string }> {
    const nested = path.join(ROOT, "skills", name, "skills");
    const subCommands = fs.existsSync(nested)
      ? fs.readdirSync(nested).map((sub) => path.join(nested, sub, "SKILL.md")).filter((file) => fs.existsSync(file))
      : [];
    return [skillFile(name), ...subCommands].map((file) => {
      const lines = read(file).split(/\r?\n/);
      const end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
      return { head: lines.slice(0, end + 1).join("\n"), text: lines.slice(end + 1).join("\n") };
    });
  }

  /** What the model reads as instructions. */
  const instructionsOf = (name: string) => instructionFiles(name).map((file) => file.text).join("\n");

  /** Skills with `tool` in the `allowed-tools` line of the root file or of a sub-command. */
  const declaring = (tool: string) =>
    skillNames.filter((name) =>
      instructionFiles(name).some((file) => new RegExp(`^allowed-tools:.*\\b${tool}\\b`, "m").test(file.head)),
    );

  /** Every file under a skill, text or not, as paths with `/`. */
  function filesOf(name: string): Array<{ rel: string; text: string }> {
    const dir = path.join(ROOT, "skills", name);
    return (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((rel) => fs.statSync(path.join(dir, rel)).isFile() && !rel.includes("__pycache__"))
      .map((rel) => ({ rel: rel.split(path.sep).join("/"), text: read(path.join(dir, rel)) }));
  }

  it("should keep the skills that do not work elsewhere to the known list", () => {
    // Arrange
    const unsupported = [...skillsFound]
      .flatMap(([name, found]) => found.filter((f) => f.support === "unsupported").map((f) => `${name}: ${f.code}`))
      .sort();

    // Act
    const added = unsupported.filter((entry) => !KNOWN_UNSUPPORTED.has(entry));
    const fixed = [...KNOWN_UNSUPPORTED].filter((entry) => !unsupported.includes(entry));

    // Assert
    expect(added, "new content that does not work outside Claude Code").toEqual([]);
    expect(fixed, "fixed: remove these from KNOWN_UNSUPPORTED").toEqual([]);
  });

  it("should agree with a plain line count on forked skills, denied tools and scoped rules", () => {
    // Arrange: the same three questions, asked without the classifier
    const forked = withKey(skillNames.map(skillFile), /^context:\s*fork\s*$/m).map((file) =>
      path.basename(path.dirname(file)),
    );
    const denied = withKey(agentFiles, /^disallowedTools:/m);
    const scoped = withKey(ruleFiles, /^paths:/m);

    // Act
    const classified = {
      forked: withCode("forked-context"),
      denied: agentFiles.filter((file) => agentFindings(read(file)).some((f) => f.code === "tool-denylist")),
      scoped: ruleFiles.filter((file) => ruleFindings(read(file)).some((f) => f.code === "path-scoped")),
    };

    // Assert
    expect(classified.forked).toEqual(forked);
    expect(classified.denied).toEqual(denied);
    expect(classified.scoped).toEqual(scoped);
    expect(forked.length).toBeGreaterThan(0);
    expect(denied.length).toBeGreaterThan(0);
    expect(scoped.length).toBeGreaterThan(0);
  });

  it("should agree with a plain text search on the question tool and on the folder", () => {
    // Arrange: counted with string searches over whole files; a section that says what to do without the tool is no loss
    const naming = skillNames.filter((name) => instructionsOf(name).includes("AskUserQuestion"));
    const asking = skillNames.filter((name) =>
      instructionFiles(name).some((file) => outsideFallback(file.text, FALLBACK.ask).includes("AskUserQuestion")),
    );
    const namesInstructions = (text: string) =>
      text.split("CLAUDE.md").slice(0, -1).some((before) => !/[\w.-]$/.test(before));
    const inMarkdown = skillNames.filter((name) =>
      filesOf(name).some((f) => f.rel.endsWith(".md") && (namesFolder(f.text) || namesInstructions(f.text))),
    );
    const inCode = skillNames.filter((name) =>
      filesOf(name).some((f) => !f.rel.endsWith(".md") && !f.text.includes("\0") && namesFolder(f.text)),
    );

    // Act
    const classified = {
      asking: withCode("ask-user-question"),
      inMarkdown: withCode("claude-path"),
      inCode: withCode("claude-path-in-code"),
    };

    // Assert
    expect(classified.asking).toEqual(asking);
    expect(withCodeBare("ask-user-question")).toEqual(naming);
    expect(classified.inMarkdown).toEqual(inMarkdown);
    expect(classified.inCode).toEqual(inCode);
    expect(naming.length).toBeGreaterThan(0);
    expect(inMarkdown.length).toBeGreaterThan(0);
  });

  it("should note, outside every loss, the skills that declare a tool their instructions never name", () => {
    // Arrange: the declaration read from the frontmatter lines, the use searched in lower case
    const mentions = (text: string, words: string[]) => words.some((word) => text.toLowerCase().includes(word));
    const wording = ["subagent", "sub-agent", "task tool", "agent tool", "task` tool", "agent` tool", "spawn", "agents in parallel", "use agents"];
    const quotedAgents = [...agentNames].flatMap((agent) => [`\`${agent}\``, `(${agent})`]);
    const everyMarkdown = (name: string) =>
      [instructionsOf(name), ...filesOf(name).filter((f) => f.rel.endsWith(".md") && !f.rel.endsWith("SKILL.md")).map((f) => f.text)].join("\n");
    const idleQuestion = declaring("AskUserQuestion").filter((name) => !mentions(instructionsOf(name), ["askuserquestion"]));
    const idleSubagent = declaring("(?:Task|Agent)").filter(
      (name) => !mentions(instructionsOf(name), wording) && !mentions(everyMarkdown(name), quotedAgents),
    );

    // Act
    const noted = withCode("tool-declared");
    const group = withCodeBare("subagent-call");

    // Assert
    expect(noted).toEqual(skillNames.filter((name) => idleQuestion.includes(name) || idleSubagent.includes(name)));
    expect(declaring("(?:Task|Agent)").filter((name) => !group.includes(name))).toEqual(idleSubagent);
    expect(idleSubagent).toContain("csp-headers");
    expect(idleQuestion.length).toBeGreaterThan(0);
    expect(skillsFound.get("csp-headers")).toEqual([
      { code: "tool-declared", support: "noted", detail: "lists Task in allowed-tools and nothing it says uses it" },
    ]);
    expect(group).not.toContain("ai-security");
  });

  it("should put in the subagent group the skills that only name the agent, wherever they name it", () => {
    // Act: on the text without its fallback sentences, which is what the patterns have to catch
    const group = withCodeBare("subagent-call");

    // Assert: two routers with the same table, a gate in the root file, a gate in a reference file, a gate in parentheses
    expect(group).toEqual(
      expect.arrayContaining(["job-hunt", "freelance-hunt", "milestone-review", "story-done", "architecture-decision"]),
    );
    expect(strip(instructionsOf("freelance-hunt"))).not.toMatch(/sub-?agent|` agent/i);
    expect(strip(instructionsOf("story-done"))).not.toMatch(/sub-?agent|spawn/i);
  });

  it("should ship no skill that asks or delegates without saying what to do where the tool is missing", () => {
    // Act
    const unhandled = [...withCode("ask-user-question"), ...withCode("subagent-call")];

    // Assert: add FALLBACK.ask or FALLBACK.subagent under the heading of the section that uses the tool
    expect(unhandled).toEqual([]);
    expect(withCodeBare("subagent-call").length).toBeGreaterThan(30);
  });

  it("should put in the subagent group every skill whose instructions say the word, sub-commands included", () => {
    // Arrange: a lower-case search for the word, in the root file and in the files it routes to
    const says = (name: string) => /sub-?agent/.test(strip(instructionsOf(name)).toLowerCase());
    const saying = skillNames.filter(says);
    const forbidding = ["xlsx-generator"];

    // Act
    const group = withCodeBare("subagent-call");

    // Assert
    expect(saying.filter((name) => !group.includes(name))).toEqual(forbidding);
    expect(group).toEqual(expect.arrayContaining(["playwright-pro", "self-improving-agent"]));
    expect(group).not.toContain("skill-auditor");
    expect(read(skillFile("playwright-pro"))).not.toMatch(/sub-?agent/i);
  });

  it("should agree with a plain text search on the arguments placeholder and injected commands", () => {
    // Arrange: substring searches over what the model reads, sub-commands included
    const placeholder = skillNames.filter((name) => instructionsOf(name).includes("$ARGUMENTS"));
    const injecting = skillNames.filter((name) =>
      instructionsOf(name).split("!`").slice(1).some((after) => /^[^`\n]+`/.test(after)),
    );

    // Act
    const classified = { placeholder: withCode("argument-placeholder"), injecting: withCode("command-injection") };

    // Assert
    expect(classified.placeholder).toEqual(placeholder);
    expect(classified.injecting).toEqual(injecting);
    expect(placeholder).toEqual(expect.arrayContaining(["changelog", "fix-issue"]));
    expect(injecting).toEqual(["quality-review", "retrospective", "sprint-plan", "what-next"]);
  });

  it("should report every profile with the pieces its definition lists", () => {
    // Arrange
    const profilesDir = path.join(ROOT, "profiles");
    const names = ["core", ...listProfiles(profilesDir).map((p) => p.name)];
    const descriptions = new Map(listSkills(path.join(ROOT, "skills")).map((s) => [s.name, s.description]));

    // Act
    const reports = names.map((name) => ({ name, report: profileReport(ROOT, [name]) }));

    // Assert
    for (const { name, report } of reports) {
      const merged = mergeProfiles(profilesDir, [name]);
      const rules = merged.rules.universal.length + merged.rules.gamedev.length;
      const catalog = merged.skills.reduce((sum, s) => sum + s.length + descriptions.get(s)!.length, 0);
      expect(report.totals.skills, `${name}: skills`).toBe(merged.skills.length);
      expect(report.totals.alwaysOnRules + report.totals.pathScopedRules, `${name}: rules`).toBe(rules);
      expect(report.catalogChars, `${name}: catalog`).toBe(catalog);
      for (const kind of ["skills", "agents", "rules"] as const) {
        const count = levels(report, kind);
        const total =
          kind === "skills" ? report.totals.skills : kind === "agents" ? report.totals.agents : rules;
        expect(count.clean + count.translated + count.degraded + count.unsupported, `${name}: ${kind}`).toBe(total);
        expect(count.clean, `${name}: ${kind} as they are`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("should measure the always-on rules of a profile in bytes", () => {
    // Arrange
    const merged = mergeProfiles(path.join(ROOT, "profiles"), ["core"]);
    const bytes = merged.rules.universal
      .map((rule) => read(path.join(ROOT, "rules", `${rule}.md`)))
      .filter((text) => !/^---\r?\n[\s\S]*?^paths:/m.test(text))
      .reduce((sum, text) => sum + Buffer.byteLength(text, "utf-8"), 0);

    // Act
    const report = profileReport(ROOT, ["core"]);

    // Assert
    expect(report.instructionsBytes).toBe(bytes);
    expect(report.instructionsBytes).toBeLessThan(CODEX_LIMITS.instructionsBytes);
  });

  it("should give every reason a level", () => {
    // Arrange
    const levelsKnown = new Set(["translated", "degraded", "unsupported", "noted"]);

    // Act
    const unknown = Object.entries(SUPPORT_OF).filter(([, level]) => !levelsKnown.has(level));

    // Assert
    expect(unknown).toEqual([]);
  });
});

describe("the portability command", () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let home: string;
  let cwd: string;
  let originalHome: string | undefined;
  let originalCwd: string;

  beforeEach(() => {
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    originalHome = process.env.SKILL_ISSUE_HOME;
    originalCwd = process.cwd();
    home = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-portability-home-"));
    cwd = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-portability-cwd-"));
    process.env.SKILL_ISSUE_HOME = home;
    process.chdir(cwd);
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    process.chdir(originalCwd);
    process.exitCode = 0;
    if (originalHome === undefined) delete process.env.SKILL_ISSUE_HOME;
    else process.env.SKILL_ISSUE_HOME = originalHome;
    for (const dir of [home, cwd]) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const output = (): string => logSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
  const errors = (): string => errorSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("\n");
  const profileCount = () => 1 + listProfiles(path.join(ROOT, "profiles")).length;

  it("should print one row per profile and write nothing when no profile is named", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand([]);

    // Assert
    const rows = output().split("\n").filter((line) => /^\s{2}\S+\s+skills \d+ \[/.test(line));
    expect(rows).toHaveLength(profileCount());
    expect(rows[0]).toMatch(/^\s{2}core\s+skills \d+ \[\d+ \| \d+ \| \d+ \| \d+\]\s+agents 0 \[0 \| 0 \| 0 \| 0\]/);
    expect(fs.readdirSync(home)).toEqual([]);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it("should print the data of every profile as JSON when asked", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand([], { json: true });

    // Assert
    const { limits, reports } = JSON.parse(output()) as { limits: typeof CODEX_LIMITS; reports: ProfileReport[] };
    expect(limits).toEqual(CODEX_LIMITS);
    expect(reports).toHaveLength(profileCount());
    expect(reports[0].profile).toBe("core");
    expect(reports[0].loaded).toEqual(["core"]);
    expect(reports[0].toTranslate.hooks).toBeGreaterThan(0);
  });

  it("should print the pieces and say where the broken ones are when a profile is named", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand(["second-brain"]);

    // Assert
    expect(output()).toContain("=== Portability to Codex CLI: second-brain ===");
    expect(output()).toMatch(/unsupported\s+skill-hooks \(1\): second-brain/);
    expect(output()).toContain("second-brain: ships its own hooks");
    expect(output()).toMatch(new RegExp(`^Skill catalog: [0-9]+ of ${CODEX_LIMITS.catalogChars} characters`, "m"));
    expect(output()).toMatch(new RegExp(`^AGENTS.md block: [0-9]+ of ${CODEX_LIMITS.instructionsBytes} bytes$`, "m"));
  });

  it("should read the content next to the CLI when no source is named", async () => {
    // Arrange: the suite pins the source; without the pin the command must still stay off the network
    const { portabilityCommand } = await import("../commands/portability.js");
    const pinned = process.env.SKILL_ISSUE_SOURCE;
    delete process.env.SKILL_ISSUE_SOURCE;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    // Act
    let requests: number;
    try {
      await portabilityCommand(["core"]);
    } finally {
      requests = fetchSpy.mock.calls.length;
      process.env.SKILL_ISSUE_SOURCE = pinned;
      fetchSpy.mockRestore();
    }

    // Assert
    expect(requests).toBe(0);
    expect(output()).toContain("=== Portability to Codex CLI: core ===");
  });

  it("should refuse a profile that does not exist instead of reporting core", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand(["testing+nope-xyz"], { json: true });

    // Assert: the refusal stays out of the stream a caller parses
    expect(errors()).toContain("No such profile: nope-xyz.");
    expect(output()).toBe("");
    expect(process.exitCode).toBe(1);
  });

  it("should print a skill that only declares a tool as noted and count it as it is", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");
    const count = levels(profileReport(ROOT, ["frontend"]), "skills");

    // Act
    await portabilityCommand(["frontend"]);

    // Assert
    expect(output()).toMatch(/^ {2}noted\s+tool-declared \([0-9]+\): .*\bcsp-headers\b/m);
    expect(output()).toContain(`skills: ${count.clean} as they are, ${count.translated} rewritten, ${count.degraded} with a loss`);
    expect(output()).not.toMatch(/subagent-call \([0-9]+\): .*\bcsp-headers\b/);
  });

  it("should title a profile asked by its old name with the name it has now", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand(["frontend+frontend-react-vite"]);

    // Assert
    expect(output()).toContain("=== Portability to Codex CLI: frontend-react-vite ===");
  });

  it("should say in the table that a declared tool is not a loss", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand([]);

    // Assert
    expect(output()).toContain("only lists Task, Agent or AskUserQuestion there is noted in the detail, not counted as a loss");
  });

  it("should report a profile once when it is named twice", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand(["core", "core+core"]);

    // Assert
    expect(output()).toContain("=== Portability to Codex CLI: core ===");
  });

  it("should refuse a name that is only a separator instead of printing every profile", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand(["+"]);

    // Assert
    expect(errors()).toContain("No such profile: +.");
    expect(output()).toBe("");
    expect(process.exitCode).toBe(1);
  });

  it("should refuse a name written as a path instead of reading a file outside the profiles", async () => {
    // Arrange
    const { portabilityCommand } = await import("../commands/portability.js");

    // Act
    await portabilityCommand(["../profiles/core"]);

    // Assert
    expect(errors()).toContain("No such profile: ../profiles/core.");
    expect(output()).toBe("");
    expect(process.exitCode).toBe(1);
  });
});

describe("the command line", () => {
  let exitSpy: ReturnType<typeof vi.spyOn>;
  let stdoutSpy: ReturnType<typeof vi.spyOn>;
  let originalArgv: string[];

  beforeEach(() => {
    originalArgv = process.argv;
    exitSpy = vi.spyOn(process, "exit").mockImplementation((() => {
      throw new Error("process.exit called");
    }) as never);
    stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    vi.resetModules();
  });

  afterEach(() => {
    process.argv = originalArgv;
    exitSpy.mockRestore();
    stdoutSpy.mockRestore();
  });

  async function help(...args: string[]): Promise<string> {
    process.argv = ["node", "skill-issue", ...args, "--help"];
    try {
      await import("../cli.js");
    } catch {
      // Commander exits after printing help.
    }
    return stdoutSpy.mock.calls.map((c: unknown[]) => String(c[0])).join("");
  }

  it("should keep the report out of the help and still answer to its name", async () => {
    // Act
    const general = await help();
    vi.resetModules();
    stdoutSpy.mockClear();
    const own = await help("portability");

    // Assert
    expect(general).toContain("doctor");
    expect(general).not.toContain("portability");
    expect(own).toContain("portability [options] [profiles...]");
    expect(own).toContain("--json");
  });
});
