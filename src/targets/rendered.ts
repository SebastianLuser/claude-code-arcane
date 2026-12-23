import { readManifest } from "../manifest.js";
import type { ContentHashes } from "../content-hash.js";
import type { MergedProfile, SkillIssueManifest } from "../types.js";
import { antigravityTarget } from "./antigravity.js";
import { codexTarget } from "./codex.js";
import type { AgentTarget } from "./index.js";

export type Bucket = keyof ContentHashes;

/** A coding agent that gets a translation of the content. Claude Code gets the content itself. */
export interface RenderedTarget extends AgentTarget {
  label: string;
  /** Where each bucket lives in a project, relative to its root. */
  homes: Readonly<Record<Bucket, string>>;
  skillsDir: string;
  /** Where the rules go, as messages name it. */
  rulesItem: string;
  /** What `clean` says it takes out of the rules. */
  rulesSummary: string;
  hooksFile: string;
  installSummary: string;
  guardNote: string;
  installNotes(root: string, merged: MergedProfile, profileNames: string[]): Array<{ warn: boolean; text: string }>;
  stage(root: string, merged: MergedProfile): string;
  hashes(base: string): ContentHashes;
  /** What of the rules the manifest lists is not on disk. */
  missingRules(base: string, names: string[]): string[];
  /** Move what an earlier release wrote somewhere else, before comparing hashes. */
  migrate?(target: string, previous: Partial<ContentHashes>): void;
  install(stage: string, target: string, previous: Partial<ContentHashes> | null): ContentHashes;
  shrink(stage: string, target: string, previous: Partial<ContentHashes>): ContentHashes;
  place(stage: string, target: string, bucket: Bucket, name: string): void;
  trash(target: string, bucket: Bucket, name: string, replacing?: boolean): void;
  clean(target: string, previous: Partial<ContentHashes>): boolean;
  wireHooks(target: string, ids: readonly string[]): boolean;
}

export const RENDERED: readonly RenderedTarget[] = [codexTarget, antigravityTarget];

/** The rendered installs a project holds. */
export function renderedInstalls(target: string): Array<{ agent: RenderedTarget; manifest: SkillIssueManifest }> {
  return RENDERED.flatMap((agent) => {
    const manifest = readManifest(target, agent);
    return manifest ? [{ agent, manifest }] : [];
  });
}
