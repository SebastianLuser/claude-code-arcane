import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { CODEX } from "./index.js";
import { copyDirSync, moveToTrash, trashPath } from "../utils.js";
import { HOOK_LIST_FILE, writeHookList } from "../hook-commands.js";
import { LEGACY_NAMES, NAMES } from "../names.js";
import type { RenderedTarget } from "./rendered.js";
import {
  agentFiles,
  CLAUDE_FOLDER,
  CLAUDE_INSTRUCTIONS,
  CODEX_LIMITS,
  frontmatter,
  markdownBody,
  profileReport,
  readSkill,
  ruleFiles,
  ruleFindings,
  shippedAgents,
  skillFindings,
  type FindingCode,
} from "../portability.js";
import { computeContentHashes, referencedDocs, type ContentHashes } from "../content-hash.js";
import type { MergedProfile } from "../types.js";

/**
 * Codex CLI's layout of skill-issue's content. Facts from its source at rust-v0.172.0:
 * project skills are read from `.agents/skills/`, the instructions file is AGENTS.md.
 */

/**
 * Where each hashed bucket lives in a project, relative to its root. Rules have one
 * item, `AGENTS.md`: the marked block of that file at the root.
 */
export const CODEX_HOME = { skills: ".agents", docs: CODEX.configDir, agents: CODEX.configDir, hooks: CODEX.configDir, rules: "." } as const;
export type CodexBucket = keyof typeof CODEX_HOME;

/** The one item of the rules bucket. */
export const RULES_BLOCK = CODEX.instructionsFile;
export const BLOCK_START = "<!-- arcane:start -->";
export const BLOCK_END = "<!-- arcane:end -->";
const BLOCK = /<!-- arcane:start -->[\s\S]*?<!-- arcane:end -->/;

const SKILLS_PATH = new RegExp(`${CLAUDE_FOLDER.source}/skills\\b`, "g");
const FOLDER = new RegExp(CLAUDE_FOLDER.source, "g");
const INSTRUCTIONS = new RegExp(CLAUDE_INSTRUCTIONS.source, "g");

/** A Markdown text with Claude Code's paths spelled the way Codex lays out the same content. */
export function rewritePaths(text: string): string {
  return text
    .replace(SKILLS_PATH, `${CODEX_HOME.skills}/skills`)
    .replace(FOLDER, CODEX.configDir)
    .replace(INSTRUCTIONS, CODEX.instructionsFile);
}

/** What the model does in Codex where a skill relies on something only Claude Code has. */
export const CODEX_NOTES: Partial<Record<FindingCode, string>> = {
  "argument-placeholder": "`$ARGUMENTS` is the text the user wrote after the skill's name; if there is none, ask for it.",
  "command-injection": "A line written !`command` is not run for you: run the command yourself and use its output.",
};

/** `skillMd` with the notes as a block right after its frontmatter, where the model reads them first. */
export function withNotes(skillMd: string, notes: string[]): string {
  if (notes.length === 0) return skillMd;
  const block = `\n> **In Codex CLI:**\n${notes.map((n) => `> - ${n}`).join("\n")}\n`;
  const end = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(skillMd);
  const at = end ? end[0].length : 0;
  return `${skillMd.slice(0, at)}${block}${skillMd.slice(at)}`;
}

function rewriteMarkdownIn(dir: string): void {
  for (const rel of fs.readdirSync(dir, { recursive: true }) as string[]) {
    if (rel.endsWith(".md")) rewriteFile(path.join(dir, rel));
  }
}

function rewriteFile(file: string): void {
  const text = fs.readFileSync(file, "utf-8");
  const rewritten = rewritePaths(text);
  if (rewritten !== text) fs.writeFileSync(file, rewritten, "utf-8");
}

/** Write the profile's skills, and the docs they name, under `out` as Codex reads them. */
export function renderCodex(root: string, merged: MergedProfile, out: string): void {
  const agents = shippedAgents(root);
  for (const skill of merged.skills) {
    const src = path.join(root, "skills", skill);
    if (!fs.existsSync(path.join(src, "SKILL.md"))) continue;
    const dst = path.join(out, CODEX_HOME.skills, "skills", skill);
    copyDirSync(src, dst);
    rewriteMarkdownIn(dst);
    const notes = skillFindings(readSkill(src), agents).flatMap((f) => CODEX_NOTES[f.code] ?? []);
    const skillMd = path.join(dst, "SKILL.md");
    if (notes.length > 0) fs.writeFileSync(skillMd, withNotes(fs.readFileSync(skillMd, "utf-8"), notes), "utf-8");
  }
  const rules = [...merged.rules.universal, ...merged.rules.gamedev];
  for (const doc of referencedDocs(root, merged.skills, rules, merged.agents)) {
    const dst = path.join(out, CODEX_HOME.docs, "docs", doc);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(root, "docs", doc), dst);
    if (doc.endsWith(".md")) rewriteFile(dst);
  }
  for (const file of CODEX_HOOK_FILES) {
    const src = path.join(root, "hooks", file);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(out, CODEX_HOME.hooks, "hooks", file);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  const block = rulesBlock(root, merged);
  if (block) fs.writeFileSync(path.join(out, RULES_BLOCK), `${block}\n`, "utf-8");
  // A profile may list a division and one of its agents: the file is still one agent.
  for (const { name, file } of new Map(merged.agents.flatMap((e) => agentFiles(root, e)).map((a) => [a.name, a])).values()) {
    const toml = agentToml(fs.readFileSync(file, "utf-8"), path.basename(file, ".md"));
    if (!toml) continue;
    const dst = path.join(out, CODEX_HOME.agents, "agents", `${name}.toml`);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, toml, "utf-8");
  }
}

/** The hook files Codex runs: the guard and what it imports. skill-issue's Bash hooks are Claude Code's only. */
export const CODEX_HOOK_FILES = [NAMES.hookFile, LEGACY_NAMES.hookFile, "guard.mjs", "session-watch.mjs"] as const;

const HOOK_SCRIPT = `${CODEX.configDir}/hooks/${NAMES.hookFile}`;
const LEGACY_HOOK_SCRIPT = `${CODEX.configDir}/hooks/${LEGACY_NAMES.hookFile}`;

/**
 * The guard as a Codex hook. Codex names every shell tool `Bash` and edits files with
 * `apply_patch`; it runs hooks with `sh -lc`, or `cmd /C` on Windows, in the session's
 * directory, and sets no variable naming the project.
 */
export const CODEX_GUARD = {
  matcher: "Bash|apply_patch",
  hooks: [
    {
      type: "command",
      command: `node "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/${HOOK_SCRIPT}" pre-tool --codex`,
      // shortcut: cmd has no command substitution, so on Windows the guard is found only when Codex starts at the project root; elsewhere it fails open.
      commandWindows: `node ${HOOK_SCRIPT} pre-tool --codex`,
      timeout: 15,
    },
  ],
};

type HooksFile = { description?: string; hooks?: Record<string, Array<{ matcher?: string; hooks?: Array<{ command?: unknown; commandWindows?: unknown }> }>> };

const isOurs = (entry: { command?: unknown; commandWindows?: unknown }) =>
  [entry.command, entry.commandWindows].some((c) => typeof c === "string" && (c.includes(HOOK_SCRIPT) || c.includes(LEGACY_HOOK_SCRIPT)));

/** A hooks.json content with skill-issue's entries taken out, and the guard put back when `wire`. The user's own hooks stay. */
export function withCodexGuard(file: HooksFile, wire: boolean): HooksFile {
  const hooks = { ...(file.hooks ?? {}) };
  for (const [event, groups] of Object.entries(hooks)) {
    if (!Array.isArray(groups)) continue;
    const kept = groups
      .map((g) => ({ ...g, hooks: (g.hooks ?? []).filter((e) => !isOurs(e)) }))
      .filter((g, i) => g.hooks.length > 0 || (groups[i].hooks ?? []).length === 0);
    if (kept.length > 0) hooks[event] = kept;
    else delete hooks[event];
  }
  if (wire) hooks.PreToolUse = [...(hooks.PreToolUse ?? []), structuredClone(CODEX_GUARD)];
  return { ...file, hooks };
}

/**
 * Wire the guard into `.codex/hooks.json` and write the hook list beside it. A
 * hooks.json that does not parse is left as it is: false, the guard is not wired.
 */
export function wireCodexHooks(target: string, ids: readonly string[]): boolean {
  const dir = path.join(target, CODEX.configDir);
  const file = path.join(dir, "hooks.json");
  let current: HooksFile = {};
  if (fs.existsSync(file)) {
    try {
      current = JSON.parse(fs.readFileSync(file, "utf-8")) as HooksFile;
    } catch {
      return false;
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  const next = `${JSON.stringify(withCodexGuard(current, true), null, 2)}\n`;
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf-8") !== next) fs.writeFileSync(file, next, "utf-8");
  writeHookList(dir, ids);
  return true;
}

/** Remove `dir` and every folder under it that holds no file. */
function pruneEmpty(dir: string): void {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
  for (const name of fs.readdirSync(dir)) pruneEmpty(path.join(dir, name));
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

/**
 * Take a Codex install out of the project: what `previous` lists goes to the trash, the
 * AGENTS.md block with it, and the guard leaves hooks.json. False when hooks.json does not
 * parse: it is left as it is, guard included.
 */
export function cleanCodex(target: string, previous: Partial<ContentHashes>): boolean {
  for (const bucket of Object.keys(CODEX_HOME) as CodexBucket[]) {
    for (const name of Object.keys(previous[bucket] ?? {})) trashCodex(target, bucket, name);
  }
  const dir = path.join(target, CODEX.configDir);
  fs.rmSync(path.join(dir, HOOK_LIST_FILE), { force: true });
  fs.rmSync(path.join(dir, LEGACY_NAMES.hookList), { force: true });
  let unwired = true;
  const file = path.join(dir, "hooks.json");
  if (fs.existsSync(file)) {
    try {
      const next = withCodexGuard(JSON.parse(fs.readFileSync(file, "utf-8")) as HooksFile, false);
      const onlyHooks = Object.keys(next).every((k) => k === "hooks");
      if (onlyHooks && Object.keys(next.hooks ?? {}).length === 0) fs.rmSync(file);
      else fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
    } catch {
      unwired = false;
    }
  }
  for (const bucket of ["skills", "docs", "agents", "hooks"] as const) {
    pruneEmpty(path.join(target, CODEX_HOME[bucket], bucket));
  }
  pruneEmpty(path.join(target, CODEX_HOME.skills));
  return unwired;
}

/** The rules a profile brings that Codex cannot scope: they have no `paths:` equivalent. */
export function pathScopedRules(root: string, merged: MergedProfile): string[] {
  return ruleFiles(root, merged)
    .filter(({ file }) => ruleFindings(fs.readFileSync(file, "utf-8")).some((f) => f.code === "path-scoped"))
    .map(({ rule }) => rule);
}

/** The always-on rules as one marked block for AGENTS.md; null when the profile has none. */
export function rulesBlock(root: string, merged: MergedProfile): string | null {
  const scoped = new Set(pathScopedRules(root, merged));
  const bodies = ruleFiles(root, merged)
    .filter(({ rule }) => !scoped.has(rule))
    .map(({ file }) => rewritePaths(markdownBody(fs.readFileSync(file, "utf-8")).replace(/\r\n/g, "\n").trim()));
  if (bodies.length === 0) return null;
  const note = "<!-- Written by skill-issue from the installed profiles: `skill-issue update` rewrites what is between these markers. -->";
  return [BLOCK_START, note, ...bodies, BLOCK_END].join("\n\n");
}

/** The marked block in an AGENTS.md text, with `\n` line ends; null when there is none. */
export function readBlock(text: string): string | null {
  return BLOCK.exec(text.replace(/\r\n/g, "\n"))?.[0] ?? null;
}

const trimEnd = (s: string) => s.replace(/(\r?\n)*$/, "");
const trimStart = (s: string) => s.replace(/^(\r?\n)*/, "");

/** `text` with its block replaced by `block`, the block appended when it has none, or the block taken out when `block` is null. */
export function withBlock(text: string, block: string | null): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const fitted = block?.replace(/\n/g, eol) ?? null;
  const found = BLOCK.exec(text);
  if (found) {
    if (fitted !== null) return text.replace(BLOCK, () => fitted);
    const before = trimEnd(text.slice(0, found.index));
    const after = trimStart(text.slice(found.index + found[0].length));
    return before && after ? `${before}${eol}${eol}${after}` : before ? `${before}${eol}` : after;
  }
  if (fitted === null) return text;
  return text.trim() === "" ? `${fitted}${eol}` : `${trimEnd(text)}${eol}${eol}${fitted}${eol}`;
}

/** A TOML basic string: JSON's escapes are a subset of TOML's. */
const tomlString = (s: string) => JSON.stringify(s);

/** A TOML multi-line literal string when the text allows one, a basic string otherwise. */
function tomlText(s: string): string {
  return s.includes("'''") || /[\x00-\x08\x0b-\x1f\x7f]/.test(s) ? tomlString(s) : `'''\n${s}\n'''`;
}

/**
 * An agent as a Codex role file: name, description and its instructions. The rest of
 * the frontmatter is Claude Code's (tools, model aliases, turns) and has no equivalent.
 * Null when Codex would reject the role: it needs a description and instructions.
 */
export function agentToml(agentMd: string, fallbackName: string): string | null {
  const meta = frontmatter(agentMd);
  const name = String(meta.name ?? fallbackName).trim();
  const description = String(meta.description ?? "").trim();
  const instructions = rewritePaths(markdownBody(agentMd).replace(/\r\n/g, "\n").trim());
  if (!name || !description || !instructions) return null;
  return [
    `name = ${tomlString(name)}`,
    `description = ${tomlString(description)}`,
    `developer_instructions = ${tomlText(instructions)}`,
    "",
  ].join("\n");
}

const NO_HASHES: ContentHashes = { skills: {}, rules: {}, agents: {}, hooks: {}, docs: {} };

/** The block of the AGENTS.md under `base`; null when the file or its block is missing. */
export function blockAt(base: string): string | null {
  const file = path.join(base, RULES_BLOCK);
  return fs.existsSync(file) ? readBlock(fs.readFileSync(file, "utf-8")) : null;
}

/** The hashes of skill-issue's Codex content under a project root, or under a staging folder. */
export function codexHashes(base: string): ContentHashes {
  const block = blockAt(base);
  return {
    ...NO_HASHES,
    skills: computeContentHashes(path.join(base, CODEX_HOME.skills)).skills,
    docs: computeContentHashes(path.join(base, CODEX_HOME.docs)).docs,
    agents: computeContentHashes(path.join(base, CODEX_HOME.agents)).agents,
    hooks: computeContentHashes(path.join(base, CODEX_HOME.hooks)).hooks,
    rules: block === null ? {} : { [RULES_BLOCK]: createHash("sha256").update(block).digest("hex") },
  };
}

/** A fresh staging folder with the rendered content; the caller removes it. */
export function stageCodex(root: string, merged: MergedProfile): string {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "skill-issue-codex-"));
  renderCodex(root, merged, stage);
  return stage;
}

const relOf = (bucket: CodexBucket, name: string) => path.join(bucket, name);

/**
 * Move the installed copy into `.codex/.arcane-trash/`, out of Codex's sight but recoverable.
 * The AGENTS.md block is copied there instead, and taken out of the file unless `replacing`:
 * the new block then takes its place, where the user put it.
 */
export function trashCodex(target: string, bucket: CodexBucket, name: string, replacing = false): void {
  const trashRoot = path.join(target, CODEX.configDir);
  if (bucket === "rules") {
    const block = blockAt(target);
    if (block === null) return;
    fs.writeFileSync(trashPath(trashRoot, relOf(bucket, name)), `${block}\n`, "utf-8");
    if (!replacing) writeBlock(target, null);
    return;
  }
  const from = path.join(target, CODEX_HOME[bucket]);
  if (fs.existsSync(path.join(from, relOf(bucket, name)))) {
    moveToTrash(trashRoot, relOf(bucket, name), from);
  }
}

/** Put `block` into the project's AGENTS.md, or take it out; a file left empty goes. */
function writeBlock(target: string, block: string | null): void {
  const file = path.join(target, RULES_BLOCK);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
  const next = withBlock(text, block);
  if (next.trim() === "") fs.rmSync(file, { force: true });
  else if (next !== text) fs.writeFileSync(file, next, "utf-8");
}

/** Copy one skill folder, agent division, doc file or the rules block from the stage into the project, replacing what is there. */
export function placeCodex(stage: string, target: string, bucket: CodexBucket, name: string): void {
  if (bucket === "rules") {
    writeBlock(target, blockAt(stage));
    return;
  }
  const src = path.join(stage, CODEX_HOME[bucket], relOf(bucket, name));
  const dst = path.join(target, CODEX_HOME[bucket], relOf(bucket, name));
  fs.rmSync(dst, { recursive: true, force: true });
  if (bucket === "docs" || bucket === "hooks") {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  } else {
    copyDirSync(src, dst);
  }
}

/**
 * Take out what `previous` installed and the stage no longer has, and bring the rules
 * block in line with the stage; everything else stays as it is. Returns the hashes to record.
 */
export function shrinkCodex(stage: string, target: string, previous: Partial<ContentHashes>): ContentHashes {
  const staged = codexHashes(stage);
  const kept: ContentHashes = { skills: {}, rules: {}, agents: {}, hooks: {}, docs: {} };
  for (const bucket of Object.keys(CODEX_HOME) as CodexBucket[]) {
    for (const [name, hash] of Object.entries(previous[bucket] ?? {})) {
      if (name in staged[bucket]) kept[bucket][name] = hash;
      else trashCodex(target, bucket, name);
    }
  }
  const installed = codexHashes(target).rules[RULES_BLOCK];
  const wanted = staged.rules[RULES_BLOCK];
  if (installed && wanted && installed !== wanted) {
    if (installed !== previous.rules?.[RULES_BLOCK]) trashCodex(target, "rules", RULES_BLOCK, true);
    placeCodex(stage, target, "rules", RULES_BLOCK);
    kept.rules[RULES_BLOCK] = wanted;
  }
  return kept;
}

/**
 * Write the staged content into the project. A skill or doc already there that differs
 * from the new one, or that an earlier install wrote and this profile no longer has,
 * goes to the trash first: it may hold the user's edits.
 */
export function installStaged(stage: string, target: string, previous: Partial<ContentHashes> | null): ContentHashes {
  const staged = codexHashes(stage);
  const installed = codexHashes(target);
  for (const bucket of Object.keys(CODEX_HOME) as CodexBucket[]) {
    for (const [name, hash] of Object.entries(staged[bucket])) {
      if (installed[bucket][name] !== undefined && installed[bucket][name] !== hash) trashCodex(target, bucket, name, true);
      placeCodex(stage, target, bucket, name);
    }
    for (const name of Object.keys(previous?.[bucket] ?? {})) {
      if (!(name in staged[bucket])) trashCodex(target, bucket, name);
    }
  }
  return staged;
}

function installNotes(root: string, merged: MergedProfile, profileNames: string[]): Array<{ warn: boolean; text: string }> {
  const notes: Array<{ warn: boolean; text: string }> = [];
  const { catalogChars } = profileReport(root, profileNames);
  if (catalogChars > CODEX_LIMITS.catalogChars) {
    notes.push({
      warn: true,
      text:
        `Skill catalog: ${catalogChars} of ${CODEX_LIMITS.catalogChars} characters. ` +
        "Past that Codex cuts descriptions, then leaves skills out of the list it shows the model.",
    });
  }
  const blockBytes = Buffer.byteLength(rulesBlock(root, merged) ?? "", "utf-8");
  if (blockBytes > CODEX_LIMITS.instructionsBytes) {
    notes.push({
      warn: true,
      text:
        `Rules: ${blockBytes} of ${CODEX_LIMITS.instructionsBytes} bytes. ` +
        `Codex reads ${CODEX.instructionsFile} files up to that budget and drops the rest.`,
    });
  }
  const scoped = pathScopedRules(root, merged);
  if (scoped.length > 0) {
    notes.push({ warn: false, text: `Left out, scoped with paths: (Codex has no equivalent): ${scoped.join(", ")}.` });
  }
  notes.push({ warn: false, text: "Not written for Codex yet: session hooks (session watch, compaction, session log), permissions, status line, output style." });
  return notes;
}

export const codexTarget: RenderedTarget = {
  ...CODEX,
  label: "Codex",
  homes: CODEX_HOME,
  skillsDir: `${CODEX_HOME.skills}/skills`,
  rulesItem: RULES_BLOCK,
  hooksFile: `${CODEX.configDir}/hooks.json`,
  installSummary: `skills in ${CODEX_HOME.skills}/skills/, rules in ${CODEX.instructionsFile}, agents and docs in ${CODEX.configDir}/`,
  guardNote: "Codex runs it once you trust it in /hooks; it can block, not ask",
  installNotes,
  stage: stageCodex,
  hashes: codexHashes,
  hasRules: (base) => blockAt(base) !== null,
  install: installStaged,
  shrink: shrinkCodex,
  place: placeCodex,
  trash: trashCodex,
  clean: cleanCodex,
  wireHooks: wireCodexHooks,
};
