import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CODEX } from "./index.js";
import { copyDirSync, moveToTrash } from "../utils.js";
import {
  CLAUDE_FOLDER,
  CLAUDE_INSTRUCTIONS,
  readSkill,
  shippedAgents,
  skillFindings,
  type FindingCode,
} from "../portability.js";
import { computeContentHashes, referencedDocs, type ContentHashes } from "../content-hash.js";
import type { MergedProfile } from "../types.js";

/**
 * Codex CLI's layout of Arcane's content. Facts from its source at rust-v0.172.0:
 * project skills are read from `.agents/skills/`, the instructions file is AGENTS.md.
 */

/** Where each hashed bucket lives in a project, relative to its root. */
export const CODEX_HOME = { skills: ".agents", docs: CODEX.configDir } as const;
export type CodexBucket = keyof typeof CODEX_HOME;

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
  "subagent-call": "Where it starts a subagent or hands work to a named agent, do that step yourself in this conversation.",
  "ask-user-question": "Where it says AskUserQuestion, ask in the chat: give the options as a numbered list and wait for the answer.",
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
}

const NO_HASHES: ContentHashes = { skills: {}, rules: {}, agents: {}, hooks: {}, docs: {} };

/** The hashes of Arcane's Codex content under a project root, or under a staging folder. */
export function codexHashes(base: string): ContentHashes {
  return {
    ...NO_HASHES,
    skills: computeContentHashes(path.join(base, CODEX_HOME.skills)).skills,
    docs: computeContentHashes(path.join(base, CODEX_HOME.docs)).docs,
  };
}

/** A fresh staging folder with the rendered content; the caller removes it. */
export function stageCodex(root: string, merged: MergedProfile): string {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "arcane-codex-"));
  renderCodex(root, merged, stage);
  return stage;
}

const relOf = (bucket: CodexBucket, name: string) => path.join(bucket, name);

/** Move the installed copy into `.codex/.arcane-trash/`, out of Codex's sight but recoverable. */
export function trashCodex(target: string, bucket: CodexBucket, name: string): void {
  const from = path.join(target, CODEX_HOME[bucket]);
  if (fs.existsSync(path.join(from, relOf(bucket, name)))) {
    moveToTrash(path.join(target, CODEX.configDir), relOf(bucket, name), from);
  }
}

/** Copy one skill folder or doc file from the stage into the project, replacing what is there. */
export function placeCodex(stage: string, target: string, bucket: CodexBucket, name: string): void {
  const src = path.join(stage, CODEX_HOME[bucket], relOf(bucket, name));
  const dst = path.join(target, CODEX_HOME[bucket], relOf(bucket, name));
  fs.rmSync(dst, { recursive: true, force: true });
  if (bucket === "skills") {
    copyDirSync(src, dst);
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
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
      if (installed[bucket][name] !== undefined && installed[bucket][name] !== hash) trashCodex(target, bucket, name);
      placeCodex(stage, target, bucket, name);
    }
    for (const name of Object.keys(previous?.[bucket] ?? {})) {
      if (!(name in staged[bucket])) trashCodex(target, bucket, name);
    }
  }
  return staged;
}
