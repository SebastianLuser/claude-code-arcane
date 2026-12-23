import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import chalk from "chalk";
import { readManifest, updateManifestFields, manifestPath } from "../manifest.js";
import {
  copyDirSync,
  moveToTrash,
  RELATIVE_STATUSLINE_COMMAND,
  TRASH_DIR,
  statuslineCommand,
} from "../utils.js";
import { mergeProfiles, resolveProfile } from "../profiles.js";
import { looksLikeCode } from "../detect.js";
import { parseAgentEntry } from "../agent-entries.js";
import { HOOK_LIST_FILE, healHooks, hookFiles, hookList, writeHookList, type HookMap } from "../hook-commands.js";
import { SETTINGS_ENV } from "../installer.js";
import type { SkillIssueManifest } from "../types.js";
import {
  computeContentHashes,
  computeSourceHashes,
  type ContentHashes,
} from "../content-hash.js";
import {
  resolveContentSource,
  resolveContentSourceAt,
  versionRef,
  type ContentSource,
  type SourcePreference,
} from "../content-source.js";
import { registerInstallation, pruneRegistry } from "../registry.js";
import { selfUpdateNpm, cliInvocation } from "../self-update.js";
import { CLAUDE, configDir, type AgentTarget } from "../targets/index.js";
import { RENDERED, renderedInstalls, type Bucket, type RenderedTarget } from "../targets/rendered.js";

interface UpdateOpts {
  quiet?: boolean;
  dryRun?: boolean;
  force?: boolean;
  source?: SourcePreference;
  /** Update only the current working directory (legacy behavior). */
  here?: boolean;
  /** Run the global npm self-update. Defaults to true. */
  selfUpdate?: boolean;
  /** Land on this version instead of the newest: a release, a commit, or `previous`. */
  to?: string;
}

/** `--to previous`: each installation goes back to the version its manifest recorded. */
const PREVIOUS = "previous";

/** One source per version for the whole run: a release costs a request to resolve. */
const versionSources = new Map<string, ContentSource>();

type UpdateAction =
  | "update"
  | "skip-customized"
  | "skip-unchanged"
  | "conflict"
  | "add"
  | "remove"
  | "keep-foreign";

type UpdateStatus =
  | "no-manifest"
  | "no-previous"
  | "up-to-date"
  | "no-changes"
  | "updated"
  | "dry-run"
  | "failed";


interface UpdateResult {
  target: string;
  status: UpdateStatus;
  fromVersion?: string;
  toVersion?: string;
  updated: number;
  skipped: number;
  removed: number;
}

interface UpdateItem {
  type: "skill" | "rule" | "agent" | "hook" | "doc";
  name: string;
  action: UpdateAction;
}

/**
 * General update: refresh the global npm package, then propagate content
 * updates to every registered skill-issue installation (plus the global ~/.claude
 * install if present). Use `--here` to update only the current repo.
 *
 * `--to <version>` runs the same update against that version's content, and leaves
 * the npm package alone.
 */
export async function updateCommand(opts: UpdateOpts): Promise<void> {
  if (opts.to === undefined) return runUpdate(opts);

  const fail = (message: string) => {
    if (!opts.quiet) console.log(chalk.red(message));
    process.exitCode = 1;
  };
  if (opts.to !== PREVIOUS && !versionRef(opts.to)) {
    return fail(`"${opts.to}" is not a version: use a release (v3.6.0), a commit, or \`${PREVIOUS}\`.`);
  }
  try {
    await runUpdate(opts);
  } catch (err) {
    fail(`Could not switch version: ${(err as Error).message}`);
  }
}

async function runUpdate(opts: UpdateOpts): Promise<void> {
  if (opts.here) {
    await updateTarget(process.cwd(), opts);
    return;
  }

  // 1. Keep the globally-installed CLI current. Asking for a version is not asking for
  // a newer CLI, least of all when the reason is that the newest one misbehaves.
  const self =
    opts.to === undefined
      ? await selfUpdateNpm({
          quiet: opts.quiet,
          dryRun: opts.dryRun,
          selfUpdate: opts.selfUpdate,
        })
      : null;
  if (self && !opts.quiet) {
    if (self.updated) {
      console.log(chalk.green("npm package updated to latest."));
    } else if (self.skipped && self.reason !== "dev/test environment") {
      console.log(chalk.dim(`npm self-update skipped (${self.reason}).`));
    } else if (!self.skipped) {
      console.log(chalk.yellow(`npm self-update failed: ${self.reason}`));
    }
  }

  // 2. Seed the registry with the current repo (covers pre-registry installs).
  const cwd = process.cwd();
  if ([CLAUDE, ...RENDERED].some((agent) => fs.existsSync(manifestPath(cwd, agent)))) {
    registerInstallation(cwd);
  }

  // 3. Collect all targets: registered installs + the global ~/.claude install.
  const targets = pruneRegistry().map((e) => e.path);
  const globalTarget = os.homedir();
  if (
    !process.env.VITEST &&
    fs.existsSync(manifestPath(globalTarget)) &&
    !targets.includes(globalTarget)
  ) {
    targets.push(globalTarget);
  }

  if (targets.length === 0) {
    if (!opts.quiet) {
      console.log(
        chalk.red(
          `\nNo skill-issue installations found. Run \`${cliInvocation()} install\` first.`,
        ),
      );
    }
    return;
  }

  // 4. Update each target independently; one failure must not abort the rest.
  if (!opts.quiet) {
    console.log(
      chalk.bold(`\nUpdating ${targets.length} installation${targets.length === 1 ? "" : "s"}...`),
    );
  }

  // Resolved once, after the empty-target check so an install-less machine makes no
  // network request at all, and shared by every target below. `--to previous` shares
  // none: each installation has its own version to go back to.
  const sharedSource =
    opts.to === undefined
      ? await resolveContentSource({ source: opts.source ?? "auto", quiet: opts.quiet })
      : opts.to === PREVIOUS
        ? undefined
        : await versionSource(opts.to, opts.quiet);

  const results: UpdateResult[] = [];
  for (const target of targets) {
    if (!opts.quiet) {
      console.log(chalk.bold.cyan(`\n• ${target}`));
    }
    try {
      results.push(await updateTarget(target, opts, sharedSource));
    } catch (err) {
      if (!opts.quiet) {
        console.log(chalk.red(`  Update failed: ${(err as Error).message}`));
      }
      process.exitCode = 1;
      results.push({
        target,
        status: "failed",
        updated: 0,
        skipped: 0,
        removed: 0,
      });
    }
  }

  if (!opts.quiet) {
    printGeneralSummary(results, opts.dryRun ?? false);
  }
}

async function versionSource(version: string, quiet?: boolean): Promise<ContentSource> {
  let source = versionSources.get(version);
  if (!source) {
    source = await resolveContentSourceAt(version, { quiet });
    versionSources.set(version, source);
  }
  return source;
}

/**
 * Update a single skill-issue installation directory: every agent installed in it.
 * Returns a structured result; also logs progress unless `quiet`.
 */
export async function updateTarget(
  target: string,
  opts: UpdateOpts,
  sharedSource?: ContentSource,
): Promise<UpdateResult> {
  const installs = renderedInstalls(target);
  if (installs.length === 0) return updateClaudeTarget(target, opts, sharedSource);
  const results: UpdateResult[] = [];
  if (fs.existsSync(manifestPath(target))) results.push(await updateClaudeTarget(target, opts, sharedSource));
  for (const { agent, manifest } of installs) {
    results.push(await updateRenderedTarget(agent, target, manifest, opts, sharedSource));
  }
  return results.reduce(combineResults);
}

/** Two agents of one project as one result; a status that did nothing gives way to one that did. */
function combineResults(first: UpdateResult, next: UpdateResult): UpdateResult {
  const idle: UpdateStatus[] = ["up-to-date", "no-changes", "no-previous"];
  return {
    ...first,
    status: idle.includes(first.status) ? next.status : first.status,
    updated: first.updated + next.updated,
    skipped: first.skipped + next.skipped,
    removed: first.removed + next.removed,
  };
}

/** The content this run reads for one installation; null when `--to previous` has nothing recorded. */
async function sourceFor(
  manifest: SkillIssueManifest,
  opts: UpdateOpts,
  sharedSource?: ContentSource,
): Promise<ContentSource | null> {
  if (sharedSource) return sharedSource;
  if (opts.to !== undefined) {
    const version = opts.to === PREVIOUS ? manifest.previous_source_version : opts.to;
    return version ? versionSource(version, opts.quiet) : null;
  }
  return resolveContentSource({ source: opts.source ?? "auto", quiet: opts.quiet });
}

async function updateClaudeTarget(
  target: string,
  opts: UpdateOpts,
  sharedSource?: ContentSource,
): Promise<UpdateResult> {
  const manifest = readManifest(target);

  if (!manifest) {
    if (!opts.quiet) {
      console.log(
        chalk.red(
          `No skill-issue installation found. Run \`${cliInvocation()} install\` first.`,
        ),
      );
    }
    return { target, status: "no-manifest", updated: 0, skipped: 0, removed: 0 };
  }

  // Manifests written by older CLIs could list a profile twice (core+statusline+core+audio).
  const profiles = [...new Set(manifest.profiles)];
  const profileCommand = [...new Set(manifest.profile_command.split("+"))].join("+");
  if (profiles.length !== manifest.profiles.length || profileCommand !== manifest.profile_command) {
    manifest.profiles = profiles;
    manifest.profile_command = profileCommand;
    if (!opts.dryRun) updateManifestFields(target, { profiles, profile_command: profileCommand });
  }

  // The whole run reads one source. Resolving per target cost a GitHub API request each,
  // so updating 13 installations spent 13 of the 60 an unauthenticated hour allows - and a
  // dry-run followed by the real thing spent 26. The limit is not the bug; asking 13 times
  // for an answer that cannot differ between targets is.
  const contentSource = await sourceFor(manifest, opts, sharedSource);
  if (!contentSource) {
    if (!opts.quiet) {
      console.log(chalk.yellow("No earlier version is recorded for this installation; left as it is."));
    }
    return { target, status: "no-previous", updated: 0, skipped: 0, removed: 0 };
  }
  const root = await contentSource.getContentRoot();
  const currentVersion = await contentSource.getVersion();
  const installedVersion = manifest.source_version ?? manifest.arcane_version;

  const profileNamesForSync = manifest.profile_command.split("+").filter(Boolean);
  const claudeDirForSync = configDir(target);
  const profileForSync = mergeProfiles(path.join(root, "profiles"), profileNamesForSync);

  // settings.json is wired by this CLI, not by the content: a version that predates a
  // hook file the CLI wires would leave every session running a command that is not there.
  if (opts.to !== undefined) {
    const missing = hookFiles(profileForSync.hooks).filter(
      (file) => !fs.existsSync(path.join(root, "hooks", file)),
    );
    if (missing.length > 0) {
      throw new Error(
        `Version ${currentVersion} does not ship hooks/${missing[0]}, which this CLI wires into ` +
          "settings.json. A version that old cannot be restored with this CLI.",
      );
    }
  }

  // Before the early sync rewrites any granular agent file: whether a division is still
  // byte-for-byte what skill-issue left is what lets the plan prune it below.
  const agentsAsFound = computeContentHashes(claudeDirForSync).agents;

  // The unhashed files are checked before the version gate on purpose. That gate assumes
  // equal versions imply equal content — the exact assumption that let .claude/statusline.sh
  // sit months out of date while its manifest reported the current version. These two
  // comparisons are cheap and make the assumption true instead of merely asserted.
  const earlySync = syncUnhashedFiles(
    root,
    claudeDirForSync,
    profileForSync,
    opts.dryRun ?? false,
  );
  if (earlySync.length > 0 && !opts.quiet) {
    const prefix = opts.dryRun ? "[dry-run] " : "";
    console.log(`\n${prefix}${chalk.cyan("Refreshed:")}`);
    for (const label of earlySync) {
      console.log(`  ~ ${label}`);
    }
  }

  if (installedVersion === currentVersion && !opts.force) {
    if (!opts.quiet) {
      console.log(
        earlySync.length > 0
          ? chalk.green(`Refreshed ${earlySync.length} file(s); otherwise up to date (v${currentVersion}).`)
          : chalk.green(`Already up to date (v${currentVersion}).`),
      );
    }
    return {
      target,
      status: earlySync.length > 0 ? "updated" : "up-to-date",
      fromVersion: installedVersion,
      toVersion: currentVersion,
      updated: earlySync.length,
      skipped: 0,
      removed: 0,
    };
  }

  if (!opts.quiet) {
    const heading = opts.to === undefined ? "Update available" : "Switching version";
    console.log(
      chalk.bold(`\n${heading}: ${chalk.red(installedVersion)} -> ${chalk.green(currentVersion)}`),
    );
  }
  // Under --force the version may not have changed, and then there is nothing to go back to.
  const cameFrom: Pick<SkillIssueManifest, "previous_source_version"> =
    installedVersion === currentVersion ? {} : { previous_source_version: installedVersion };
  // Always with --here: without it, `previous` sends every installation to its own
  // earlier version, the ones this run did not change included.
  const printWayBack = () => {
    if (opts.quiet || !cameFrom.previous_source_version) return;
    console.log(
      chalk.dim(
        `  Was v${installedVersion}. To go back, in this installation: ` +
          `${cliInvocation()} update --here --to ${PREVIOUS}`,
      ),
    );
  };

  const profileNames = manifest.profile_command.split("+").filter(Boolean);
  const profilesDir = path.join(root, "profiles");
  let merged = mergeProfiles(profilesDir, profileNames);
  // The coding rules live in code-flow now: a code project installed only with
  // non-code profiles would lose them to the trash on this update.
  if (!merged.loaded.includes("code-flow") && resolveProfile(profilesDir, "code-flow") && looksLikeCode(target)) {
    profileNames.push("code-flow");
    merged = mergeProfiles(profilesDir, profileNames);
    manifest.profile_command = profileNames.join("+");
    if (!opts.quiet) console.log(chalk.blue("  Code project: adding +code-flow, which carries the coding rules"));
  }

  const allRules = [...merged.rules.universal, ...merged.rules.gamedev];
  const sourceHashes = computeSourceHashes(root, merged.skills, allRules, merged.agents);
  const claudeDir = configDir(target);
  const installedHashes = computeContentHashes(claudeDir);

  // In a worktree, .claude/docs/ is a symlink to the main worktree's copy. Writing or
  // quarantining through it would edit the main install; that one updates itself.
  if (isSymlink(path.join(claudeDir, "docs"))) {
    sourceHashes.docs = {};
    installedHashes.docs = {};
  }

  // Already handled above the version gate; reusing the result keeps the reporting honest
  // without comparing the same files twice.
  const unhashed = earlySync;

  const items = computeUpdatePlan(
    manifest.content_hashes ?? null,
    installedHashes,
    sourceHashes,
    makeOwnershipCheck(manifest),
    granularAgentDivisions(merged.agents),
  );
  items.push(...prunedGranularAgents(manifest, agentsAsFound, claudeDir, merged.agents));

  const updates = items.filter((i) => i.action === "update" || i.action === "add" || i.action === "conflict");
  const skipped = items.filter((i) => i.action === "skip-customized" || i.action === "skip-unchanged");
  const removed = items.filter((i) => i.action === "remove");
  // --force exists to overwrite locally modified files, and those land as skip-customized —
  // an action the `updates` filter deliberately excludes. Counting them as work under
  // --force is what keeps the early return below from swallowing the whole point of the flag.
  const forcible = opts.force
    ? items.filter((i) => i.action === "skip-customized")
    : [];

  if (!opts.quiet) {
    printUpdateSummary(items, opts.dryRun ?? false);
  }

  if (updates.length === 0 && removed.length === 0 && forcible.length === 0) {
    // Nothing was copied, but the content already matches the source, so this
    // install *is* on the new version. Recording that is what ends the update.
    //
    // Without this write the manifest keeps the old version, the early
    // "already up to date" check above never short-circuits, and every future
    // run announces the same phantom update and then applies nothing to it.
    //
    // Guarded on dryRun because this block sits above the dry-run return: a
    // preview that rewrites the manifest is not a preview.
    if (!opts.dryRun) {
      updateManifestFields(target, {
        arcane_version: currentVersion,
        source_version: currentVersion,
        ...cameFrom,
        updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
        content_hashes: hashesToRecord(
          installedHashes,
          manifest.content_hashes ?? null,
          items,
          opts.force ?? false,
        ),
        installed_skills: merged.skills,
        installed_rules: allRules,
        installed_agents: merged.agents,
        profiles: merged.loaded,
        profile_command: manifest.profile_command,
        total_skills: merged.skills.length,
        total_rules: allRules.length,
      });
    }
    if (!opts.quiet) {
      console.log(
        unhashed.length > 0
          ? chalk.green(`\nRefreshed ${unhashed.length} file(s); no other changes to apply.`)
          : chalk.green("\nNo changes to apply."),
      );
    }
    if (!opts.dryRun) printWayBack();
    // Settings and unhashed files may still have changed here: the summary has to count
    // them, or a run that edited settings.json reports the install as unchanged.
    const refreshed = opts.dryRun ? "dry-run" : "updated";
    return {
      target,
      status: unhashed.length > 0 ? refreshed : "no-changes",
      fromVersion: installedVersion,
      toVersion: currentVersion,
      updated: unhashed.length,
      skipped: skipped.length,
      removed: 0,
    };
  }

  if (opts.dryRun) {
    return {
      target,
      status: "dry-run",
      fromVersion: installedVersion,
      toVersion: currentVersion,
      updated: updates.length,
      skipped: skipped.length,
      removed: removed.length,
    };
  }

  applyUpdates(items, root, claudeDir, merged, opts.force ?? false);

  const newHashes = computeContentHashes(claudeDir);
  updateManifestFields(target, {
    arcane_version: currentVersion,
    source_version: currentVersion,
    ...cameFrom,
    updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    content_hashes: hashesToRecord(
      newHashes,
      manifest.content_hashes ?? null,
      items,
      opts.force ?? false,
    ),
    installed_skills: merged.skills,
    installed_rules: allRules,
    installed_agents: merged.agents,
    profiles: merged.loaded,
    profile_command: manifest.profile_command,
    total_skills: merged.skills.length,
    total_rules: allRules.length,
  });

  if (!opts.quiet) {
    console.log(chalk.green(`\nUpdated to v${currentVersion}.`));
    console.log(`  ${updates.length} updated, ${skipped.length} skipped, ${removed.length} removed`);
  }
  printWayBack();

  return {
    target,
    status: "updated",
    fromVersion: installedVersion,
    toVersion: currentVersion,
    updated: updates.length,
    skipped: skipped.length,
    removed: removed.length,
  };
}

/** A rendered install, through the same three-way plan from a staging copy. */
async function updateRenderedTarget(
  agent: RenderedTarget,
  target: string,
  manifest: SkillIssueManifest,
  opts: UpdateOpts,
  sharedSource?: ContentSource,
): Promise<UpdateResult> {
  const say = (line: string) => {
    if (!opts.quiet) console.log(line);
  };
  const contentSource = await sourceFor(manifest, opts, sharedSource);
  if (!contentSource) {
    say(chalk.yellow(`${agent.label}: no earlier version is recorded for this installation; left as it is.`));
    return { target, status: "no-previous", updated: 0, skipped: 0, removed: 0 };
  }
  const root = await contentSource.getContentRoot();
  const currentVersion = await contentSource.getVersion();
  const installedVersion = manifest.source_version ?? manifest.arcane_version;
  const versions = { fromVersion: installedVersion, toVersion: currentVersion };
  if (installedVersion === currentVersion && !opts.force) {
    say(chalk.green(`${agent.label}: already up to date (v${currentVersion}).`));
    return { target, status: "up-to-date", ...versions, updated: 0, skipped: 0, removed: 0 };
  }

  const merged = mergeProfiles(path.join(root, "profiles"), manifest.profile_command.split("+").filter(Boolean));
  if (!opts.dryRun) agent.migrate?.(target, manifest.content_hashes ?? {});
  const stage = agent.stage(root, merged);
  try {
    const items = computeUpdatePlan(
      manifest.content_hashes ?? null,
      agent.hashes(target),
      agent.hashes(stage),
      makeOwnershipCheck(manifest),
    );
    say(chalk.bold(`\n${agent.label}: ${installedVersion} -> ${currentVersion}`));
    if (!opts.quiet) printUpdateSummary(items, opts.dryRun ?? false, agent);
    const count = (...actions: UpdateAction[]) => items.filter((i) => actions.includes(i.action)).length;
    const counts = { updated: count("update", "add", "conflict"), skipped: count("skip-customized", "skip-unchanged"), removed: count("remove") };
    if (opts.dryRun) return { target, status: "dry-run", ...versions, ...counts };

    const force = opts.force ?? false;
    for (const item of items) {
      const bucket = `${item.type}s` as Bucket;
      if (item.action === "conflict" || item.action === "remove") agent.trash(target, bucket, item.name, item.action === "conflict");
      if (item.action === "update" || item.action === "add" || item.action === "conflict" || (item.action === "skip-customized" && force)) {
        agent.place(stage, target, bucket, item.name);
      }
    }
    if (!agent.wireHooks(target, merged.hooks)) {
      say(chalk.yellow(`${agent.label}: ${agent.hooksFile} does not parse; the guard is not wired.`));
    }
    const previous = installedVersion === currentVersion ? {} : { previous_source_version: installedVersion };
    updateManifestFields(
      target,
      {
        arcane_version: currentVersion,
        source_version: currentVersion,
        ...previous,
        updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
        content_hashes: hashesToRecord(agent.hashes(target), manifest.content_hashes ?? null, items, force),
        installed_skills: merged.skills,
        profiles: merged.loaded,
        total_skills: merged.skills.length,
      },
      agent,
    );
    say(chalk.green(`${agent.label}: updated to v${currentVersion}.`));
    return { target, status: counts.updated + counts.removed > 0 ? "updated" : "no-changes", ...versions, ...counts };
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

function printGeneralSummary(results: UpdateResult[], isDryRun: boolean): void {
  const prefix = isDryRun ? chalk.yellow("[dry-run] ") : "";
  const updated = results.filter((r) => r.status === "updated" || r.status === "dry-run").length;
  const unchanged = results.filter((r) => r.status === "up-to-date" || r.status === "no-changes").length;
  const failed = results.filter((r) => r.status === "failed");
  const noPrevious = results.filter((r) => r.status === "no-previous").length;

  console.log(chalk.bold(`\n${prefix}Done. ${results.length} installation${results.length === 1 ? "" : "s"} processed:`));
  console.log(
    `  ${chalk.green(updated)} ${isDryRun ? "would change" : "updated"}, ${chalk.dim(unchanged + " unchanged")}` +
      (noPrevious > 0 ? `, ${chalk.yellow(noPrevious + " with no earlier version")}` : "") +
      (failed.length > 0 ? `, ${chalk.red(failed.length + " failed")}` : ""),
  );
  for (const r of failed) console.log(chalk.red(`    failed: ${r.target}`));
}

/** Hashes as a manifest stores them: older manifests predate some categories. */
type ManifestHashes = NonNullable<SkillIssueManifest["content_hashes"]>;

type ContentType = "skills" | "rules" | "agents" | "hooks" | "docs";

/**
 * Files skill-issue shipped under docs/ in an earlier version and no longer does.
 *
 * docs/ was copied at install and never revisited, so manifests written before it was
 * tracked hold no record of which docs are skill-issue's. Ownership there falls back to this
 * list: these few are removed, and every other unrecorded file in .claude/docs/ is
 * treated as the user's own. Taken from `git log --diff-filter=DR -- docs/`.
 */
const RETIRED_DOCS: ReadonlySet<string> = new Set([
  "RELEASE-SETUP.md",
  "trusted-publishing-setup.md",
  "presentations/arcane-overview.pptx",
  "presentations/arcane-overview-12.pptx",
  "presentations/build_arcane_deck.py",
  "presentations/build_arcane_deck_12.py",
]);

/** Output styles no longer shipped; update moves an installed copy to the trash. */
const RETIRED_STYLES: readonly string[] = ["arcane"];

/** Files templates/gamedev/ shipped to .claude/skills/_templates/ and no longer does. */
const RETIRED_TEMPLATES: readonly string[] = [
  "architecture-decision-record.md",
  "pitch-document.md",
  "project-stage-report.md",
  "sound-bible.md",
  "technical-design-document.md",
  "test-evidence.md",
  "test-plan.md",
];

type OwnershipCheck = (type: ContentType, name: string) => boolean;

/**
 * Did skill-issue put this file there?
 *
 * The update plan used to answer "is it in the source?" instead, and deleted
 * everything that was not - including skills and agents the user wrote by hand,
 * which no manifest ever claimed. Verified loss: a 1.4.0 -> 2.8.0 update wiped two
 * hand-written skills (~20 KB each) out of `.claude/skills/`. What the source
 * knows says whether a file is *current*; only the manifest says whether it is
 * *ours*, and deleting is the one decision that needs the second question.
 */
function makeOwnershipCheck(manifest: SkillIssueManifest): OwnershipCheck {
  const hashes = manifest.content_hashes;
  if (hashes) {
    return (type, name) => {
      if (type === "docs" && !hashes.docs) return RETIRED_DOCS.has(name);
      return name in (hashes[type] ?? {});
    };
  }

  // Installs written before content_hashes existed - the same old ones most likely to
  // have accumulated local content. The name lists have been in the manifest all along.
  const skills = new Set(manifest.installed_skills ?? []);
  const rules = new Set(
    (manifest.installed_rules ?? []).map((r) => (r.endsWith(".md") ? r : `${r}.md`)),
  );
  const agents = new Set(
    (manifest.installed_agents ?? []).map((a) => parseAgentEntry(a).division),
  );

  return (type, name) => {
    switch (type) {
      case "skills":
        return skills.has(name);
      case "rules":
        return rules.has(name);
      case "agents":
        return agents.has(name);
      case "hooks":
        // No manifest ever listed hooks by name, and the installer writes
        // .claude/hooks/ wholesale, so there is nothing else they could be.
        return true;
      case "docs":
        return RETIRED_DOCS.has(name);
    }
  };
}

/**
 * Divisions a profile populates one agent at a time (`agents: [product/ux-lead]`).
 *
 * `computeSourceHashes` resolves an entry as `agents/<entry>`, which is a directory
 * only for a whole division: a granular entry produced no source hash at all, so the
 * plan read the installed division as an orphan and deleted an agent the active
 * profile had explicitly asked for - and never re-added it, since `add` needs the
 * same missing hash. They are exempt from the hashed plan and refreshed file by file
 * in syncUnhashedFiles() instead. A division named both ways (core ships `quality`
 * whole, backend-go adds `quality/security-architect`) installs whole and stays hashed.
 */
function granularAgentDivisions(entries: string[]): Set<string> {
  const whole = new Set<string>();
  const partial = new Set<string>();
  for (const raw of entries) {
    const { division, agent } = parseAgentEntry(raw);
    (agent ? partial : whole).add(division);
  }
  for (const division of whole) partial.delete(division);
  return partial;
}

/**
 * Agents left behind when a division goes from whole to granular.
 *
 * Such a division is exempt from the hashed plan (see granularAgentDivisions), so when a
 * profile swapped `engineering` for `engineering/go-engineer` nothing removed the other
 * eighteen: the manifest said seven agents and the disk held twenty-two. A file goes to
 * the trash only when the division is exactly as skill-issue left it (its hash before this
 * run matches the manifest); one edit anywhere in it and every file stays.
 */
function prunedGranularAgents(
  manifest: SkillIssueManifest,
  asFound: Record<string, string>,
  claudeDir: string,
  entries: string[],
): UpdateItem[] {
  const wanted = new Map<string, Set<string>>();
  for (const raw of entries) {
    const { division, agent } = parseAgentEntry(raw);
    if (!agent) continue;
    if (!wanted.has(division)) wanted.set(division, new Set());
    wanted.get(division)!.add(`${agent}.md`);
  }
  const items: UpdateItem[] = [];
  for (const division of granularAgentDivisions(entries)) {
    const recorded = manifest.content_hashes?.agents?.[division];
    if (!recorded || recorded !== asFound[division]) continue;
    for (const file of fs.readdirSync(path.join(claudeDir, "agents", division))) {
      if (file.endsWith(".md") && !wanted.get(division)!.has(file)) {
        items.push({ type: "agent", name: `${division}/${file}`, action: "remove" });
      }
    }
  }
  return items;
}

/**
 * The hashes this run should record, which are not the ones on disk.
 *
 * The manifest hash answers one question: what did skill-issue put there? A snapshot of
 * `.claude/` answers a different one - what is there now - and the two differ in exactly
 * the two places where the protection lives.
 *
 * Foreign content is dropped. computeContentHashes() reads the whole tree, so recording
 * it verbatim makes the manifest claim every hand-written skill sitting there, and the
 * next run reads that claim as "skill-issue installed this" and removes it.
 *
 * Customized content keeps the hash it was installed with. A file skipped as
 * `skip-customized` was skipped *because* it no longer matches what shipped; storing its
 * current bytes tells the next run that your edit is what skill-issue installed, and the
 * comparison flips from "you changed this" to "the source changed, overwrite it" - with
 * no backup, since only conflicts get one. The protection lasted exactly one update.
 * Keeping the prior hash holds `skip-customized` for as long as the source stays put,
 * and turns a genuine upstream change into a `conflict`, which quarantines first.
 *
 * Under `--force` the customized files really were overwritten from the source, so their
 * fresh hashes are the honest record.
 */
function hashesToRecord(
  fresh: ContentHashes,
  previous: ManifestHashes | null,
  items: UpdateItem[],
  force: boolean,
): ContentHashes {
  const recorded: ContentHashes = {
    skills: { ...fresh.skills },
    rules: { ...fresh.rules },
    agents: { ...fresh.agents },
    hooks: { ...fresh.hooks },
    docs: { ...fresh.docs },
  };

  for (const item of items) {
    const bucket = `${item.type}s` as ContentType;

    // A removed file another agent's install shares is still on disk.
    if (item.action === "keep-foreign" || item.action === "remove") {
      delete recorded[bucket][item.name];
      continue;
    }

    if (item.action === "skip-customized" && !force) {
      const asInstalled = previous?.[bucket]?.[item.name];
      if (asInstalled) recorded[bucket][item.name] = asInstalled;
    }
  }

  return recorded;
}

function computeUpdatePlan(
  manifestHashes: ManifestHashes | null,
  installedHashes: ContentHashes,
  sourceHashes: ContentHashes,
  owned: OwnershipCheck,
  exemptAgentDivisions: ReadonlySet<string> = new Set(),
): UpdateItem[] {
  const items: UpdateItem[] = [];

  for (const contentType of ["skills", "rules", "agents", "hooks", "docs"] as const) {
    const itemType = contentType === "skills" ? "skill"
      : contentType === "rules" ? "rule"
      : contentType === "agents" ? "agent"
      : contentType === "hooks" ? "hook"
      : "doc";

    const manifest = manifestHashes?.[contentType] ?? {};
    const installed = installedHashes[contentType];
    const source = sourceHashes[contentType];

    const allKeys = new Set([
      ...Object.keys(manifest),
      ...Object.keys(installed),
      ...Object.keys(source),
    ]);

    for (const key of allKeys) {
      if (contentType === "agents" && exemptAgentDivisions.has(key)) continue;

      const mHash = manifest[key] ?? null;
      const iHash = installed[key] ?? null;
      const sHash = source[key] ?? null;

      const action = resolveAction(mHash, iHash, sHash, owned(contentType, key));
      if (action) {
        items.push({ type: itemType, name: key, action });
      }
    }
  }

  return items;
}

function resolveAction(
  manifestHash: string | null,
  installedHash: string | null,
  sourceHash: string | null,
  owned: boolean,
): UpdateAction | null {
  if (!sourceHash && !installedHash) return null;

  if (sourceHash && !installedHash) return "add";

  if (!sourceHash && installedHash) return owned ? "remove" : "keep-foreign";

  if (!manifestHash) {
    if (installedHash === sourceHash) return "skip-unchanged";
    // A name the user owns that the source also ships: overwriting it is right (the
    // profile asks for it) but doing so unannounced is how the local copy vanished.
    if (!owned) return "conflict";
    return "update";
  }

  if (manifestHash === installedHash && installedHash === sourceHash) return "skip-unchanged";
  if (manifestHash === installedHash && sourceHash !== installedHash) return "update";
  if (manifestHash !== installedHash && manifestHash === sourceHash) return "skip-customized";
  if (manifestHash !== installedHash && installedHash === sourceHash) return "skip-unchanged";

  return "conflict";
}

function printUpdateSummary(items: UpdateItem[], isDryRun: boolean, agent: AgentTarget = CLAUDE): void {
  const prefix = isDryRun ? chalk.yellow("[dry-run] ") : "";

  const updates = items.filter((i) => i.action === "update");
  const adds = items.filter((i) => i.action === "add");
  const conflicts = items.filter((i) => i.action === "conflict");
  const customized = items.filter((i) => i.action === "skip-customized");
  const removed = items.filter((i) => i.action === "remove");
  const foreign = items.filter((i) => i.action === "keep-foreign");

  if (updates.length > 0) {
    console.log(`\n${prefix}${chalk.cyan("Will update:")}`);
    for (const item of updates) {
      console.log(`  ${chalk.green("~")} ${item.type}: ${item.name}`);
    }
  }

  if (adds.length > 0) {
    console.log(`\n${prefix}${chalk.cyan("Will add:")}`);
    for (const item of adds) {
      console.log(`  ${chalk.green("+")} ${item.type}: ${item.name}`);
    }
  }

  if (removed.length > 0) {
    console.log(`\n${prefix}${chalk.cyan("Will remove")} ${chalk.dim(`(moved to ${agent.configDir}/${TRASH_DIR}/)`)}:`);
    for (const item of removed) {
      console.log(`  ${chalk.red("-")} ${item.type}: ${item.name}`);
    }
  }

  if (foreign.length > 0) {
    console.log(`\n${chalk.cyan("Left alone")} ${chalk.dim("(not installed by skill-issue)")}:`);
    for (const item of foreign) {
      console.log(`  ${chalk.dim("=")} ${item.type}: ${item.name}`);
    }
  }

  if (conflicts.length > 0) {
    console.log(
      `\n${prefix}${chalk.yellow("Conflicts (will update)")} ${chalk.dim(`(old copy to ${agent.configDir}/${TRASH_DIR}/)`)}:`,
    );
    for (const item of conflicts) {
      console.log(`  ${chalk.yellow("!")} ${item.type}: ${item.name}`);
    }
  }

  if (customized.length > 0) {
    console.log(`\n${prefix}${chalk.dim("Skipped (locally customized):")}`);
    for (const item of customized) {
      console.log(`  ${chalk.dim("  " + item.type + ": " + item.name)}`);
    }
  }
}

function applyUpdates(
  items: UpdateItem[],
  root: string,
  claudeDir: string,
  merged: ReturnType<typeof mergeProfiles>,
  force: boolean,
): void {
  for (const item of items) {
    // Not ours and not in the source: there is nothing to update it to, so even
    // --force ("overwrite locally modified files") has no business here.
    if (item.action === "keep-foreign") continue;

    if (item.action === "skip-unchanged" || item.action === "skip-customized") {
      if (item.action === "skip-customized" && force) {
        applyItem(item, root, claudeDir);
      }
      continue;
    }

    if (item.action === "conflict") {
      quarantineItem(item, claudeDir);
      applyItem(item, root, claudeDir);
      continue;
    }

    if (item.action === "update" || item.action === "add") {
      applyItem(item, root, claudeDir);
      continue;
    }

    if (item.action === "remove") {
      quarantineItem(item, claudeDir);
    }
  }
}

/**
 * Refresh the installed files that live outside the hashed categories.
 *
 * `.claude/statusline.sh` and `.claude/output-styles/*.md` are not under
 * .claude/{skills,rules,agents,hooks}, so computeContentHashes() never sees them and
 * computeUpdatePlan() can never schedule them. They were written once at install and then
 * drifted forever — a project could report the current version while running a months-old
 * statusline.
 *
 * Runs before the update plan so it also covers the "no hashed changes" early return, which
 * is precisely when a stale statusline would otherwise never be touched.
 */
function syncUnhashedFiles(
  root: string,
  claudeDir: string,
  merged: ReturnType<typeof mergeProfiles>,
  dryRun: boolean,
): string[] {
  const targets: Array<{ src: string; dst: string; label: string }> = [];

  // Keyed on the installed file too, not just the profile: settings.json can wire
  // .claude/statusline.sh in an install whose profile_command never listed "statusline"
  // (older installs did exactly that), and skipping those left an active status line
  // running the slow version forever.
  const statuslineDst = path.join(claudeDir, "statusline.sh");
  if (merged.loaded.includes("statusline") || fs.existsSync(statuslineDst)) {
    targets.push({
      src: path.join(root, "hooks", "statusline.sh"),
      dst: statuslineDst,
      label: "statusline.sh",
    });
  }
  for (const style of merged.output_styles) {
    targets.push({
      src: path.join(root, "output-styles", `${style}.md`),
      dst: path.join(claudeDir, "output-styles", `${style}.md`),
      label: `output-styles/${style}.md`,
    });
  }

  // A granular agent entry installs one file into a division directory, which is not
  // what computeSourceHashes() models (it resolves `agents/<entry>` as a directory).
  // The hashed plan therefore read the division as an orphan and deleted it. Syncing
  // per file is also closer to what the entry means than a division-wide hash was.
  for (const raw of merged.agents) {
    const { division, agent } = parseAgentEntry(raw);
    if (!agent) continue;
    targets.push({
      src: path.join(root, "agents", division, `${agent}.md`),
      dst: path.join(claudeDir, "agents", division, `${agent}.md`),
      label: `agents/${division}/${agent}.md`,
    });
  }

  // Same story for the gamedev templates: the installer writes templates/gamedev/ to
  // .claude/skills/_templates/, a path no profile lists and no source hash covers, so
  // every update scheduled them for deletion.
  if (merged.rules.gamedev.length > 0) {
    const templatesSrc = path.join(root, "templates", "gamedev");
    if (fs.existsSync(templatesSrc)) {
      for (const rel of fs.readdirSync(templatesSrc, { recursive: true }) as string[]) {
        const src = path.join(templatesSrc, rel);
        if (!fs.statSync(src).isFile()) continue;
        targets.push({
          src,
          dst: path.join(claudeDir, "skills", "_templates", rel),
          label: `skills/_templates/${String(rel).split(path.sep).join("/")}`,
        });
      }
    }
  }

  const changed: string[] = [];

  // Nothing records which _templates/ files are skill-issue's, so retiring one needs a
  // name here, like RETIRED_DOCS; otherwise every game project keeps the stale copy.
  for (const name of RETIRED_TEMPLATES) {
    const dst = path.join(claudeDir, "skills", "_templates", name);
    if (!fs.existsSync(dst) || fs.existsSync(path.join(root, "templates", "gamedev", name))) continue;
    changed.push(`skills/_templates/${name} (retired, moved to ${TRASH_DIR}/)`);
    if (dryRun) continue;
    moveToTrash(claudeDir, path.relative(claudeDir, dst));
  }
  for (const name of RETIRED_STYLES) {
    const dst = path.join(claudeDir, "output-styles", `${name}.md`);
    if (!fs.existsSync(dst) || fs.existsSync(path.join(root, "output-styles", `${name}.md`))) continue;
    changed.push(`output-styles/${name}.md (retired, moved to ${TRASH_DIR}/)`);
    if (dryRun) continue;
    moveToTrash(claudeDir, path.relative(claudeDir, dst));
  }
  for (const t of targets) {
    if (!fs.existsSync(t.src)) continue;
    const src = fs.readFileSync(t.src);
    if (fs.existsSync(t.dst) && src.equals(fs.readFileSync(t.dst))) continue;

    changed.push(t.label);
    if (dryRun) continue;

    if (fs.existsSync(t.dst)) {
      // Same contract as a hashed conflict: never overwrite without a backup, and the
      // backup goes to the trash, not beside the file (a `.md.bak` per agent piled up).
      moveToTrash(claudeDir, path.relative(claudeDir, t.dst));
    }
    fs.mkdirSync(path.dirname(t.dst), { recursive: true });
    fs.copyFileSync(t.src, t.dst);
  }

  // generateSettings() only runs at install, so anything it wires stayed inert on an
  // install that already existed. Patch the individual keys rather than regenerating,
  // so hooks and permissions the user edited survive.
  const settingsPath = path.join(claudeDir, "settings.json");
  if (fs.existsSync(settingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
      let dirty = false;

      // A style shipped to an existing install stayed inert: the file was there and
      // nothing referenced it.
      const activeStyle = merged.output_styles[0];
      if (activeStyle && settings.outputStyle !== activeStyle) {
        changed.push(`settings.json (outputStyle: ${activeStyle})`);
        settings.outputStyle = activeStyle;
        dirty = true;
      }

      // Only the global install rewrites here: its settings.json is inherited by every
      // project that declares no statusLine, and the relative command it used to get
      // resolves against whichever project is open. In one without
      // .claude/statusline.sh that exits 127 and Claude Code drops the bar silently.
      // A project install keeps the relative form, so this is a no-op for it.
      const wanted = statuslineCommand(path.dirname(claudeDir));
      const current = settings.statusLine as { command?: string } | undefined;
      if (
        wanted !== RELATIVE_STATUSLINE_COMMAND &&
        current &&
        current.command !== wanted
      ) {
        changed.push("settings.json (statusLine path)");
        settings.statusLine = { ...current, command: wanted };
        dirty = true;
      }

      // Hooks were wired with paths relative to the session's directory, which miss
      // inside a worktree without committed hooks, and the guard did not exist yet.
      if (settings.hooks && typeof settings.hooks === "object") {
        const healed = healHooks(settings.hooks as HookMap, path.dirname(claudeDir), merged.hooks);
        if (healed.length > 0) {
          changed.push(`settings.json (${healed.join(", ")})`);
          dirty = true;
        }
      }

      // The hooks read this list to know what this install's profiles want them to do.
      let listed = "";
      try {
        listed = fs.readFileSync(path.join(claudeDir, HOOK_LIST_FILE), "utf-8");
      } catch {
        // Written for the first time below.
      }
      if (listed !== hookList(merged.hooks)) {
        changed.push(HOOK_LIST_FILE);
        if (!dryRun) writeHookList(claudeDir, merged.hooks);
      }

      // Core allowed `Bash(gh *)` before 2.13, which also lets Claude delete repos,
      // releases and secrets without asking. Swap it for the narrowed list core ships.
      const allow = settings.permissions?.allow;
      if (Array.isArray(allow) && allow.includes("Bash(gh *)")) {
        const narrowed = merged.permissions.allow.filter((r) => r.startsWith("Bash(gh ") && !allow.includes(r));
        settings.permissions.allow = allow.flatMap((r: unknown) => (r === "Bash(gh *)" ? narrowed : [r]));
        changed.push("settings.json (Bash(gh *) narrowed)");
        dirty = true;
      }

      // Older installs have no env, so skill scripts crashed on Windows. A value
      // the user set (even PYTHONUTF8=0) is theirs to keep.
      const env = (settings.env ??= {});
      for (const [key, value] of Object.entries(SETTINGS_ENV)) {
        if (env[key] === undefined) {
          env[key] = value;
          changed.push(`settings.json (env: ${key}=${value})`);
          dirty = true;
        }
      }

      if (dirty && !dryRun) {
        fs.writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`, "utf-8");
      }
    } catch {
      // Unparseable settings.json is the user's to fix; never clobber it here.
    }
  }

  return changed;
}

function applyItem(item: UpdateItem, root: string, claudeDir: string): void {
  const src = getSourcePath(item, root);
  const dst = getInstalledPath(item, claudeDir);

  if (!src || !fs.existsSync(src)) return;

  if (item.type === "skill" || item.type === "agent") {
    if (fs.existsSync(dst)) {
      fs.rmSync(dst, { recursive: true, force: true });
    }
    copyDirSync(src, dst);
  } else {
    const dir = path.dirname(dst);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.copyFileSync(src, dst);
  }
}

/**
 * Move the installed copy into `.claude/.arcane-trash/`, out of the way but recoverable.
 *
 * Never in place. A `<name>.bak` next to the original is invisible for a rule or a hook,
 * but `.claude/skills/foo.bak/` still holds a SKILL.md and `.claude/agents/game.bak/`
 * still holds agent definitions - so the copy skill-issue just replaced or removed keeps
 * loading, under the same `name:` as the real one. The trash sits outside
 * `.claude/{skills,rules,agents,hooks}`, where neither Claude Code nor
 * computeContentHashes() looks.
 */
function quarantineItem(item: UpdateItem, claudeDir: string): void {
  const installed = getInstalledPath(item, claudeDir);
  if (!fs.existsSync(installed)) return;
  moveToTrash(claudeDir, path.relative(claudeDir, installed));
}

function getSourcePath(item: UpdateItem, root: string): string | null {
  switch (item.type) {
    case "skill":
      return path.join(root, "skills", item.name);
    case "rule": {
      const direct = path.join(root, "rules", item.name);
      if (fs.existsSync(direct)) return direct;
      return path.join(root, "rules", "gamedev", item.name);
    }
    case "agent":
      return path.join(root, "agents", item.name);
    case "hook":
      return path.join(root, "hooks", item.name);
    case "doc":
      return path.join(root, "docs", item.name);
    default:
      return null;
  }
}

function getInstalledPath(item: UpdateItem, claudeDir: string): string {
  switch (item.type) {
    case "skill":
      return path.join(claudeDir, "skills", item.name);
    case "rule":
      return path.join(claudeDir, "rules", item.name);
    case "agent":
      return path.join(claudeDir, "agents", item.name);
    case "hook":
      return path.join(claudeDir, "hooks", item.name);
    case "doc":
      return path.join(claudeDir, "docs", item.name);
  }
}

function isSymlink(p: string): boolean {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}
