import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ANTIGRAVITY } from "./index.js";
import {
  cleanContent,
  codexHashes,
  installStaged,
  placeCodex,
  renderHooks,
  renderShared,
  rewritePaths,
  shrinkCodex,
  trashCodex,
  type CodexBucket,
  type Layout,
} from "./codex.js";
import { agentFiles, frontmatter, markdownBody, ruleFiles } from "../portability.js";
import { writeHookList } from "../hook-commands.js";
import { NAMES } from "../names.js";
import type { ContentHashes } from "../content-hash.js";
import type { MergedProfile } from "../types.js";
import type { RenderedTarget } from "./rendered.js";

/**
 * Antigravity CLI's layout: everything under `.agents/`. Rules are one file each, because
 * it truncates an instructions file past 24,000 bytes; AGENTS.md is left to Codex.
 */
const DIR = ANTIGRAVITY.configDir;
const HOMES = { skills: DIR, docs: DIR, agents: DIR, hooks: DIR, rules: DIR } as const;
const LAYOUT: Layout = { configDir: DIR, homes: HOMES };

export const ANTIGRAVITY_RULE_BYTES = 24_000;

const MODELS: Record<string, string> = { opus: "pro", haiku: "flash" };

const lf = (s: string) => s.replace(/\r\n/g, "\n");
const body = (md: string) => rewritePaths(lf(markdownBody(md)).trim(), DIR);

/** A rule with its trigger: `paths:` becomes `globs`, the rest is always on. */
export function antigravityRule(ruleMd: string): string {
  const paths = [frontmatter(ruleMd).paths ?? []].flat().map(String);
  const trigger = paths.length > 0 ? `trigger: glob\nglobs: ${JSON.stringify(paths.join(", "))}` : "trigger: always_on";
  return `---\n${trigger}\n---\n\n${body(ruleMd)}\n`;
}

/** A subagent file, or null without a description and instructions. Tool limits are not carried over. */
export function antigravityAgent(agentMd: string, fallbackName: string): string | null {
  const meta = frontmatter(agentMd);
  const name = String(meta.name ?? fallbackName).trim();
  const description = String(meta.description ?? "").trim();
  const instructions = body(agentMd);
  if (!name || !description || !instructions) return null;
  const model = MODELS[String(meta.model ?? "")] ?? "inherit";
  return `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\nmodel: ${model}\n---\n\n${instructions}\n`;
}

function write(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, "utf-8");
}

function renderedRules(root: string, merged: MergedProfile): Array<{ name: string; text: string }> {
  return ruleFiles(root, merged).map(({ file }) => ({ name: path.basename(file), text: antigravityRule(fs.readFileSync(file, "utf-8")) }));
}

function stage(root: string, merged: MergedProfile): string {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-agy-"));
  renderShared(root, merged, out);
  renderHooks(root, out, DIR);
  for (const { name, text } of renderedRules(root, merged)) write(path.join(out, DIR, "rules", name), text);
  // Antigravity scans one level: divisions are flattened, one file per agent.
  for (const { name, file } of new Map(merged.agents.flatMap((e) => agentFiles(root, e)).map((a) => [a.name, a])).values()) {
    const text = antigravityAgent(fs.readFileSync(file, "utf-8"), path.basename(file, ".md"));
    if (text) write(path.join(out, DIR, "agents", `${path.basename(name)}.md`), text);
  }
  return out;
}

export const ANTIGRAVITY_GUARD_NAME = "skill-issue-guard";

/** The guard as a named Antigravity hook. It runs with `.agents/` as its directory, from any subfolder. */
export const ANTIGRAVITY_GUARD = {
  PreToolUse: [
    {
      matcher: "run_command|write_file|edit_file",
      hooks: [{ type: "command", command: `node hooks/${NAMES.hookFile} pre-tool --antigravity`, timeout: 15 }],
    },
  ],
};

/** `.agents/hooks.json` with the guard put or taken out; false when it does not parse, and stays as it is. */
function writeGuard(target: string, wire: boolean): boolean {
  const file = path.join(target, DIR, "hooks.json");
  let hooks: Record<string, unknown> = {};
  if (fs.existsSync(file)) {
    try {
      hooks = JSON.parse(fs.readFileSync(file, "utf-8")) as Record<string, unknown>;
    } catch {
      return false;
    }
  } else if (!wire) return true;
  delete hooks[ANTIGRAVITY_GUARD_NAME];
  if (wire) hooks[ANTIGRAVITY_GUARD_NAME] = ANTIGRAVITY_GUARD;
  if (Object.keys(hooks).length === 0) fs.rmSync(file);
  else write(file, `${JSON.stringify(hooks, null, 2)}\n`);
  return true;
}

function installNotes(root: string, merged: MergedProfile): Array<{ warn: boolean; text: string }> {
  const notes = renderedRules(root, merged)
    .filter(({ text }) => Buffer.byteLength(text, "utf-8") > ANTIGRAVITY_RULE_BYTES)
    .map(({ name }) => ({ warn: true, text: `Rule ${name} is over ${ANTIGRAVITY_RULE_BYTES} bytes: Antigravity cuts it.` }));
  notes.push({ warn: false, text: "Agents keep no tool limits: a read-only agent can edit there." });
  notes.push({ warn: false, text: "Not written for Antigravity: session hooks, permissions, status line, output style." });
  return notes;
}

export const antigravityTarget: RenderedTarget = {
  ...ANTIGRAVITY,
  label: "Antigravity",
  homes: HOMES,
  skillsDir: `${DIR}/skills`,
  rulesItem: `${DIR}/rules/`,
  rulesSummary: `its rules in ${DIR}/rules/`,
  hooksFile: `${DIR}/hooks.json`,
  installSummary: `skills, rules, agents and docs in ${DIR}/`,
  guardNote: "asks where Claude Code would; without a terminal that is a no",
  installNotes,
  stage,
  hashes: (base) => codexHashes(base, LAYOUT),
  missingRules: (base, names) => names.filter((n) => !fs.existsSync(path.join(base, DIR, "rules", n))).map((n) => `rule ${n}`),
  install: (from, target, previous) => installStaged(from, target, previous, LAYOUT),
  shrink: (from, target, previous) => shrinkCodex(from, target, previous, LAYOUT),
  place: (from, target, bucket, name) => placeCodex(from, target, bucket as CodexBucket, name, LAYOUT),
  trash: (target, bucket, name, replacing) => trashCodex(target, bucket as CodexBucket, name, replacing, LAYOUT),
  clean(target: string, previous: Partial<ContentHashes>) {
    cleanContent(target, previous, LAYOUT);
    return writeGuard(target, false);
  },
  wireHooks(target, ids) {
    if (!writeGuard(target, true)) return false;
    writeHookList(path.join(target, DIR), ids);
    return true;
  },
};
