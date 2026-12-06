import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { agentSourcePath, parseAgentEntry } from "./agent-entries.js";
import { mergeProfiles } from "./profiles.js";
import { CLAUDE, regexLiteral } from "./targets/index.js";
import { isBuildArtifact } from "./utils.js";
import type { MergedProfile } from "./types.js";

/**
 * What happens to content written for Claude Code when another agent reads it.
 *
 * This measures, it installs nothing. The facts about Codex CLI come from reading its
 * source at tag rust-v0.172.0, not from running it: no Codex binary was available.
 */

/** `translated`: travels after a mechanical rewrite. `degraded`: loads and loses something. `unsupported`: does not work as shipped. */
export type Support = "translated" | "degraded" | "unsupported";

/** Every reason a piece can be reported for, with the level that reason carries. `noted` is no level: nothing is lost. */
export const SUPPORT_OF = {
  "tool-declared": "noted",
  "name-too-long": "unsupported",
  "no-description": "unsupported",
  "description-cut": "degraded",
  "forked-context": "degraded",
  "model-ignored": "degraded",
  "ask-user-question": "degraded",
  "subagent-call": "degraded",
  "argument-placeholder": "degraded",
  "command-injection": "degraded",
  "claude-path": "translated",
  "claude-path-in-code": "unsupported",
  "skill-hooks": "unsupported",
  "tool-denylist": "degraded",
  "tool-allowlist": "degraded",
  "permission-mode": "degraded",
  "agent-memory": "degraded",
  "preloaded-skills": "degraded",
  "max-turns": "degraded",
  "model-alias": "degraded",
  "path-scoped": "unsupported",
} as const satisfies Record<string, Support | "noted">;

export type FindingCode = keyof typeof SUPPORT_OF;

export interface Finding {
  code: FindingCode;
  support: Support | "noted";
  detail: string;
}

const finding = (code: FindingCode, detail: string): Finding => ({ code, support: SUPPORT_OF[code], detail });

/** Limits Codex CLI applies to what it loads. */
export const CODEX_LIMITS = {
  /** A longer `name` makes the skill fail to load. */
  skillNameChars: 64,
  /** Each description is cut here. */
  descriptionChars: 1024,
  /** Floor of the skill catalog budget (the real one is 2% of the context window): past it descriptions are cut, then skills dropped. */
  catalogChars: 8000,
  /** AGENTS.md files are concatenated up to this size. */
  instructionsBytes: 32 * 1024,
} as const;

/** The folder by name, however the path is spelled; not a longer name that starts like it (`.claude-plugin`, `.claude.json`). */
export const CLAUDE_FOLDER = new RegExp(`(?<![\\w.-])${regexLiteral(CLAUDE.configDir)}(?![\\w-]|\\.\\w)`);
/** The instructions file by name, which Codex reads as AGENTS.md. */
export const CLAUDE_INSTRUCTIONS = new RegExp(`(?<![\\w.-])${regexLiteral(CLAUDE.instructionsFile)}\\b`);
const namesClaude = (text: string) => CLAUDE_FOLDER.test(text) || CLAUDE_INSTRUCTIONS.test(text);
/** Positional `$1` is left out: the skills use it for SQL parameters and amounts of money. */
const ARGUMENTS = /\$ARGUMENTS\b/;
/** Claude Code runs the command and puts its output in place before the model reads the skill. */
const INJECTED_COMMAND = /!`[^`\n]+`/;
/** Model names only Claude Code resolves. */
const MODEL_ALIASES = new Set(["sonnet", "opus", "haiku", "inherit"]);
/** The tool by its name, capitalised as Claude Code spells it: "agent tool abuse" is prose. */
const SUBAGENT_TOOL = /\b(?:Agent|Task)`? tool\b/;
/** A sentence up to the word, so one that forbids it ("Do NOT spawn sub-agents") can be told apart. */
const SUBAGENT_SENTENCE = /[^.\n]*?\bsub-?agents?(?:_type)?\b/gi;
const FORBIDS = /\b(?:not|never|without|don't)\b/i;
/** A name in backticks or in parentheses, which is how the skills write the agent they send work to. */
const QUOTED_NAME = /`([a-z0-9-]+)`|\(([a-z0-9-]+)\)/g;
/** Wording that is a delegation only next to the declared tool: alone, "spawn" is also what a game does with an enemy. */
const SPAWNS = /\bspawn\w*\b|\bagents? in parallel\b|\buse agents\b/i;
/** A sub-command the root SKILL.md sends the model to read: instructions, like the root. */
const NESTED_SKILL = /\/SKILL\.md$/;

/** The sentence a section of a skill carries when it also says what to do without the tool; such a section loses nothing. */
export const FALLBACK = {
  ask: "Where AskUserQuestion is not available, ask in the chat with the options as a numbered list and wait for the answer.",
  subagent: "If you cannot start subagents, do these steps yourself, taking each agent's role in turn.",
} as const;

/** `text` without the sections (split at Markdown headings) that carry `sentence`. */
export function withoutFallback(text: string, sentence: string): string {
  return text
    .split(/^(?=#{1,6} )/m)
    .filter((section) => !section.includes(sentence))
    .join("");
}

/** The YAML block at the top of a Markdown file; empty when there is none or it does not parse. */
export function frontmatter(text: string): Record<string, unknown> {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!block) return {};
  try {
    const parsed = yaml.load(block[1]);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A Markdown file without its frontmatter. */
export function markdownBody(text: string): string {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---/, "");
}

export interface SkillSource {
  /** The text of SKILL.md. */
  skillMd: string;
  /** Every other text file of the skill, by its path inside the skill folder with `/`. */
  files: ReadonlyArray<{ path: string; text: string }>;
}

/**
 * What Codex CLI would lose or break in one skill. `agentNames` are the agents that
 * ship: a skill that sends work to one of them by name starts a subagent too.
 */
export function skillFindings(skill: SkillSource, agentNames: ReadonlySet<string> = new Set()): Finding[] {
  const meta = frontmatter(skill.skillMd);
  const nested = skill.files.filter((f) => NESTED_SKILL.test(f.path));
  const text = [skill.skillMd, ...nested.map((f) => f.text)].map(markdownBody).join("\n");
  const name = String(meta.name ?? "");
  const description = String(meta.description ?? "").trim();
  const found: Finding[] = [];

  if (name.length > CODEX_LIMITS.skillNameChars) {
    found.push(finding("name-too-long", `name is ${name.length} characters; past ${CODEX_LIMITS.skillNameChars} the skill does not load`));
  }
  if (!description) {
    found.push(finding("no-description", "a skill without a description does not load"));
  } else if (description.length > CODEX_LIMITS.descriptionChars) {
    found.push(finding("description-cut", `description is ${description.length} characters and is cut at ${CODEX_LIMITS.descriptionChars}`));
  }
  if (meta.context === "fork" || meta.agent !== undefined) {
    const agent = meta.agent === undefined ? "a subagent" : `the agent ${String(meta.agent)}`;
    found.push(finding("forked-context", `context and agent are ignored: it runs in the main conversation, not in ${agent}`));
  }
  if (meta.model !== undefined) {
    found.push(finding("model-ignored", `model: ${String(meta.model)} is ignored`));
  }

  // The loss is in what the skill tells the model to do: allowed-tools is not read at all.
  // A declared subagent tool is still evidence: with it, an agent named in a reference file counts as use too.
  const declared = [meta, ...nested.map((f) => frontmatter(f.text))].map((m) => String(m["allowed-tools"] ?? "")).join("\n");
  const declares = (tool: string) => new RegExp(`\\b${tool}\\b`).test(declared);
  const references = skill.files.filter((f) => f.path.endsWith(".md")).map((f) => f.text);
  const instructions = [skill.skillMd, ...nested.map((f) => f.text)].map(markdownBody);
  const lacking = (sentence: string) => (texts: string[]) => texts.map((t) => withoutFallback(t, sentence)).join("\n");
  const unused: string[] = [];
  if (lacking(FALLBACK.ask)(instructions).includes("AskUserQuestion")) {
    found.push(finding("ask-user-question", "asks through AskUserQuestion, a tool only Claude Code has"));
  } else if (declares("AskUserQuestion") && !text.includes("AskUserQuestion")) {
    unused.push("AskUserQuestion");
  }
  const declaresSubagents = declares("Task") || declares("Agent");
  const delegation = (only: string, withRefs: string) => {
    const startsSubagent = [...only.matchAll(SUBAGENT_SENTENCE)].some((sentence) => !FORBIDS.test(sentence[0]));
    const delegates = [...(declaresSubagents ? withRefs : only).matchAll(QUOTED_NAME)]
      .map((m) => m[1] ?? m[2])
      .filter((agent) => agentNames.has(agent));
    const uses = SUBAGENT_TOOL.test(only) || startsSubagent || delegates.length > 0 || (declaresSubagents && SPAWNS.test(only));
    return { uses, delegates };
  };
  const strip = lacking(FALLBACK.subagent);
  const unhandled = delegation(strip(instructions), strip([...instructions, ...references]));
  if (unhandled.uses) {
    const how = unhandled.delegates.length > 0 ? `sends work to the agent ${[...new Set(unhandled.delegates)].join(", ")}` : "starts a subagent";
    found.push(finding("subagent-call", `${how} with Claude Code's tool`));
  } else if (!delegation(text, [text, ...references].join("\n")).uses) {
    unused.push(...["Task", "Agent"].filter(declares));
  }
  if (unused.length > 0) {
    found.push(finding("tool-declared", `lists ${unused.join(", ")} in allowed-tools and nothing it says uses ${unused.length > 1 ? "them" : "it"}`));
  }
  if (ARGUMENTS.test(text)) {
    found.push(finding("argument-placeholder", "$ARGUMENTS is not filled in: the model reads it as written"));
  }
  if (INJECTED_COMMAND.test(text)) {
    found.push(finding("command-injection", "!`command` is not run: the model gets the command, not its output"));
  }

  const markdown = [{ path: "SKILL.md", text: skill.skillMd }, ...skill.files.filter((f) => f.path.endsWith(".md"))];
  const inMarkdown = markdown.filter((f) => namesClaude(f.text)).map((f) => f.path);
  if (inMarkdown.length > 0) {
    found.push(finding("claude-path", `names ${CLAUDE.configDir} or ${CLAUDE.instructionsFile} in ${inMarkdown.join(", ")}; the installer can rewrite Markdown`));
  }
  const inCode = skill.files.filter((f) => !f.path.endsWith(".md") && CLAUDE_FOLDER.test(f.text)).map((f) => f.path);
  if (inCode.length > 0) {
    found.push(finding("claude-path-in-code", `${CLAUDE.configDir} is written into ${inCode.join(", ")}; rewriting Markdown does not reach it`));
  }
  if (skill.files.some((f) => f.path.startsWith("hooks/"))) {
    found.push(finding("skill-hooks", "ships its own hooks, wired through Claude Code's plugin format"));
  }
  return found;
}

/** What Codex CLI would drop from one agent: its TOML form keeps a name, a description and the instructions. */
export function agentFindings(agentMd: string): Finding[] {
  const meta = frontmatter(agentMd);
  const dropped: Array<[key: string, code: FindingCode, detail: string]> = [
    ["disallowedTools", "tool-denylist", "disallowedTools is dropped: the agent can use tools it is forbidden here"],
    ["tools", "tool-allowlist", "tools is dropped: the agent gets every tool"],
    ["permissionMode", "permission-mode", "permissionMode is dropped: there is no sandbox per agent"],
    ["memory", "agent-memory", "memory is dropped"],
    ["skills", "preloaded-skills", "skills is dropped: none is preloaded"],
    ["maxTurns", "max-turns", "maxTurns is dropped"],
  ];
  const found = dropped.filter(([key]) => meta[key] !== undefined).map(([, code, detail]) => finding(code, detail));
  if (MODEL_ALIASES.has(String(meta.model))) {
    found.push(finding("model-alias", `model: ${String(meta.model)} is an alias only Claude Code resolves`));
  }
  if (namesClaude(agentMd)) {
    found.push(finding("claude-path", `names ${CLAUDE.configDir} or ${CLAUDE.instructionsFile} in its instructions; the installer can rewrite them`));
  }
  return found;
}

/** A rule scoped with `paths:` has nowhere to go: Codex only scopes by directory. One without it joins AGENTS.md. */
export function ruleFindings(ruleMd: string): Finding[] {
  const found: Finding[] = [];
  if (frontmatter(ruleMd).paths !== undefined) {
    found.push(finding("path-scoped", "scoped with paths:, which has no equivalent; it would be left out"));
  }
  if (namesClaude(ruleMd)) {
    found.push(finding("claude-path", `names ${CLAUDE.configDir} or ${CLAUDE.instructionsFile} in its text; the installer can rewrite it`));
  }
  return found;
}

type Kind = "skills" | "agents" | "rules";

export interface ProfileReport {
  /** The profiles asked for, joined with `+`. */
  profile: string;
  /** Every profile that ended up loaded, `core` and workflows included. */
  loaded: string[];
  totals: { skills: number; agents: number; alwaysOnRules: number; pathScopedRules: number };
  /** The pieces behind each reason, each with what was found in it. */
  findings: Record<Kind, Partial<Record<FindingCode, Array<{ name: string; detail: string }>>>>;
  /** Characters of every skill name and description, against CODEX_LIMITS.catalogChars. */
  catalogChars: number;
  /** Bytes of the rules that would be written into AGENTS.md, against CODEX_LIMITS.instructionsBytes. */
  instructionsBytes: number;
  /** Settings that have a destination in another format: hook ids wired and permission rules. */
  toTranslate: { hooks: number; permissionRules: number };
  /** Pieces with no destination at all. */
  omitted: string[];
}

const WORST_FIRST: readonly Support[] = ["unsupported", "degraded", "translated"];

/** How many pieces of one kind end at each level, each counted once at its worst finding. */
export function levels(report: ProfileReport, kind: Kind): Record<Support | "clean", number> {
  const total =
    kind === "skills"
      ? report.totals.skills
      : kind === "agents"
        ? report.totals.agents
        : report.totals.alwaysOnRules + report.totals.pathScopedRules;
  const counts = { unsupported: 0, degraded: 0, translated: 0, clean: total };
  const seen = new Set<string>();
  for (const level of WORST_FIRST) {
    for (const [code, pieces] of Object.entries(report.findings[kind])) {
      if (SUPPORT_OF[code as FindingCode] !== level) continue;
      for (const { name } of pieces) {
        if (seen.has(name)) continue;
        seen.add(name);
        counts[level]++;
        counts.clean--;
      }
    }
  }
  return counts;
}

const TEXT_FILE_BYTES = 1024 * 1024;

/** A skill folder as skillFindings() reads it. Binary and oversized files hold no path worth finding. */
export function readSkill(skillDir: string): SkillSource {
  const files: Array<{ path: string; text: string }> = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (isBuildArtifact(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(skillDir, full).split(path.sep).join("/");
      if (rel === "SKILL.md" || fs.statSync(full).size > TEXT_FILE_BYTES) continue;
      const bytes = fs.readFileSync(full);
      if (!bytes.includes(0)) files.push({ path: rel, text: bytes.toString("utf-8") });
    }
  };
  walk(skillDir);
  return { skillMd: fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf-8"), files };
}

/** The name of every agent that ships, without its division. */
export function shippedAgents(root: string): Set<string> {
  const dir = path.join(root, "agents");
  if (!fs.existsSync(dir)) return new Set();
  return new Set(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((rel) => rel.endsWith(".md"))
      .map((rel) => path.basename(rel, ".md")),
  );
}

/** The agent files an `agents:` entry of a profile brings, by `division/name`. */
export function agentFiles(root: string, entry: string): Array<{ name: string; file: string }> {
  const source = agentSourcePath(root, entry);
  if (!source) return [];
  const { division, agent } = parseAgentEntry(entry);
  if (agent) return [{ name: `${division}/${agent}`, file: source }];
  return (fs.readdirSync(source, { recursive: true }) as string[])
    .filter((rel) => rel.endsWith(".md"))
    .sort()
    .map((rel) => ({
      name: `${division}/${rel.split(path.sep).join("/").replace(/\.md$/, "")}`,
      file: path.join(source, rel),
    }));
}

/** The rule files a merged profile brings that exist in `root`; gamedev ones named `gamedev/<rule>`. */
export function ruleFiles(root: string, merged: MergedProfile): Array<{ rule: string; file: string }> {
  return [
    ...merged.rules.universal.map((rule) => ({ rule, file: path.join(root, "rules", `${rule}.md`) })),
    ...merged.rules.gamedev.map((rule) => ({ rule: `gamedev/${rule}`, file: path.join(root, "rules", "gamedev", `${rule}.md`) })),
  ].filter(({ file }) => fs.existsSync(file));
}

/** What a set of profiles would lose in Codex CLI, read from the content in `root`. */
export function profileReport(root: string, profileNames: string[]): ProfileReport {
  const merged = mergeProfiles(path.join(root, "profiles"), profileNames);
  const findings: ProfileReport["findings"] = { skills: {}, agents: {}, rules: {} };
  const record = (kind: Kind, name: string, found: Finding[]) => {
    for (const { code, detail } of found) (findings[kind][code] ??= []).push({ name, detail });
  };

  const agentNames = shippedAgents(root);
  let catalogChars = 0;
  let skills = 0;
  for (const name of merged.skills) {
    const dir = path.join(root, "skills", name);
    if (!fs.existsSync(path.join(dir, "SKILL.md"))) continue;
    const skill = readSkill(dir);
    const meta = frontmatter(skill.skillMd);
    skills++;
    catalogChars += String(meta.name ?? "").length + String(meta.description ?? "").trim().length;
    record("skills", name, skillFindings(skill, agentNames));
  }

  // A profile may list a division and one of its agents: the file is still one agent.
  const agents = new Map(merged.agents.flatMap((entry) => agentFiles(root, entry)).map((a) => [a.name, a.file]));
  for (const [name, file] of agents) {
    record("agents", name, agentFindings(fs.readFileSync(file, "utf-8")));
  }

  let alwaysOnRules = 0;
  let pathScopedRules = 0;
  let instructionsBytes = 0;
  for (const { rule, file } of ruleFiles(root, merged)) {
    const text = fs.readFileSync(file, "utf-8");
    const found = ruleFindings(text);
    record("rules", rule, found);
    if (found.some((f) => f.code === "path-scoped")) {
      pathScopedRules++;
    } else {
      alwaysOnRules++;
      instructionsBytes += Buffer.byteLength(text, "utf-8");
    }
  }

  return {
    profile: profileNames.join("+"),
    loaded: merged.loaded,
    totals: { skills, agents: agents.size, alwaysOnRules, pathScopedRules },
    findings,
    catalogChars,
    instructionsBytes,
    toTranslate: {
      hooks: merged.hooks.length,
      permissionRules: merged.permissions.allow.length + merged.permissions.deny.length,
    },
    omitted: [
      ...(merged.loaded.includes("statusline") ? ["status line"] : []),
      ...merged.output_styles.map((style) => `output style ${style}`),
    ],
  };
}
