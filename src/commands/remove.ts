import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { readManifest, writeManifestFile } from "../manifest.js";
import { mergeProfiles, parseProfile, resolveProfile, sameProfile } from "../profiles.js";
import {
  isGranular,
  parseAgentEntry,
  removeAgentEntry,
} from "../agent-entries.js";
import { moveToTrash, TRASH_DIR } from "../utils.js";
import { CLAUDE, configDir } from "../targets/index.js";
import { renderedInstalls, type RenderedTarget } from "../targets/rendered.js";
import type { SkillIssueManifest } from "../types.js";
import type { ContentHashes } from "../content-hash.js";
import {
  resolveContentSource,
  resolveContentSourceForVersion,
  type SourcePreference,
} from "../content-source.js";

/** Skills `remove` refuses to touch. */
function coreSkills(root: string): string[] {
  const core = resolveProfile(path.join(root, "profiles"), "core");
  return core ? parseProfile(core.file).skills : [];
}

export interface RemoveOpts {
  source?: SourcePreference;
}

export async function removeCommand(
  items: string[],
  opts: RemoveOpts = {},
): Promise<void> {
  const target = process.cwd();
  const manifest = readManifest(target);
  const rendered = renderedInstalls(target);

  if (!manifest && rendered.length === 0) {
    console.error(
      chalk.red(
        "No skill-issue-manifest.json found. Run `npx not-a-skill-issue install` first.",
      ),
    );
    process.exit(1);
  }

  // Read the manifest before resolving content: what gets deleted comes from the
  // profile YAML, so it has to be the YAML of the version that was installed.
  // Resolving the current version instead is how `remove +profile` ended up
  // reporting success while leaving that profile's agent directories on disk.
  const installed = manifest ?? rendered[0].manifest;
  const source = opts.source
    ? await resolveContentSource({ source: opts.source })
    : await resolveContentSourceForVersion(
        installed.source_version ?? installed.arcane_version,
      );
  const root = await source.getContentRoot();

  for (const install of rendered) removeFromRendered(install.agent, root, target, items, install.manifest);
  if (manifest) removeFromClaude(root, target, items, manifest);
}

function removeFromClaude(
  root: string,
  target: string,
  items: string[],
  manifest: SkillIssueManifest,
): void {

  const removedSkills: string[] = [];
  const removedAgents: string[] = [];
  const removedProfiles: string[] = [];
  const skipped: string[] = [];

  for (const item of items) {
    if (item.startsWith("+")) {
      const profileName = item.slice(1);
      const result = removeProfile(
        root,
        target,
        profileName,
        manifest,
      );
      removedSkills.push(...result.skills);
      removedAgents.push(...result.agents);
      if (result.removed) removedProfiles.push(profileName);
      else skipped.push(item);
    } else {
      const result = removeSkill(root, target, item, manifest);
      if (result === "removed") removedSkills.push(item);
      else skipped.push(item);
    }
  }

  manifest.total_skills = manifest.installed_skills.length;
  manifest.total_rules =
    manifest.installed_rules.length;
  writeManifestFile(target, manifest);

  const totalRemoved =
    removedSkills.length + removedAgents.length + removedProfiles.length;
  console.log(chalk.bold(`\nRemoved ${totalRemoved} items:`));
  for (const p of removedProfiles)
    console.log(chalk.magenta(`  [ok] +${p} (profile)`));
  for (const s of removedSkills)
    console.log(chalk.green(`  [ok] ${s} (skill)`));
  for (const a of removedAgents)
    console.log(chalk.cyan(`  [ok] ${a} (agent dir)`));
  for (const s of skipped)
    console.log(chalk.dim(`  [skip] ${s}`));
  if (totalRemoved > 0) console.log(chalk.dim(`  Removed files are in ${CLAUDE.configDir}/${TRASH_DIR}/`));
}

/**
 * The same removal for a rendered install: render what stays and take out what the
 * install had beyond it, so docs only a removed skill named go with it.
 */
function removeFromRendered(agent: RenderedTarget, root: string, target: string, items: string[], manifest: SkillIssueManifest): void {
  let command = manifest.profile_command.split("+").filter(Boolean);
  const core = new Set(coreSkills(root));
  const installedSkills = new Set(manifest.installed_skills);
  const dropped = new Set<string>();
  const skipped: string[] = [];
  for (const item of items) {
    const name = item.startsWith("+") ? command.find((p) => sameProfile(p, item.slice(1))) : undefined;
    if (name && name !== "core") command = command.filter((p) => p !== name);
    else if (!item.startsWith("+") && !core.has(item) && installedSkills.has(item)) dropped.add(item);
    else skipped.push(item);
  }
  const merged = mergeProfiles(path.join(root, "profiles"), command);
  const after = { ...merged, skills: merged.skills.filter((s) => installedSkills.has(s) && !dropped.has(s)) };
  const stage = agent.stage(root, after);
  try {
    const before: Partial<ContentHashes> = manifest.content_hashes ?? {};
    const hashes = agent.shrink(stage, target, before);
    const gone = (Object.keys(hashes) as Array<keyof typeof hashes>).flatMap((bucket) =>
      Object.keys(before[bucket] ?? {})
        .filter((name) => !(name in hashes[bucket]))
        .map((name) => `${bucket.slice(0, -1)} ${name}`),
    );
    Object.assign(manifest, {
      profile_command: command.join("+"),
      profiles: after.loaded,
      installed_skills: after.skills,
      installed_rules: [...after.rules.universal, ...after.rules.gamedev],
      installed_agents: after.agents,
      total_skills: after.skills.length,
      total_rules: after.rules.universal.length + after.rules.gamedev.length,
      content_hashes: hashes,
    });
    writeManifestFile(target, manifest, agent);
    agent.wireHooks(target, after.hooks);
    console.log(chalk.bold(`\n${agent.label}: removed ${gone.length} items:`));
    for (const g of gone) console.log(chalk.green(`  [ok] ${g}`));
    if (before.rules?.[agent.rulesItem] && hashes.rules[agent.rulesItem] !== before.rules[agent.rulesItem]) {
      console.log(chalk.green(`  [ok] rules in ${agent.rulesItem} rewritten`));
    }
    for (const s of skipped) console.log(chalk.dim(`  [skip] ${s}`));
    if (gone.length > 0) console.log(chalk.dim(`  Removed files are in ${agent.configDir}/${TRASH_DIR}/`));
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

function removeSkill(
  root: string,
  target: string,
  skill: string,
  manifest: ReturnType<typeof readManifest> & {},
): "removed" | "skipped" {
  if (coreSkills(root).includes(skill)) {
    console.warn(
      chalk.yellow(`  WARNING: '${skill}' is a core skill. Skipping.`),
    );
    return "skipped";
  }

  const skillDir = path.join(configDir(target), "skills", skill);
  if (!fs.existsSync(skillDir)) return "skipped";

  moveToTrash(configDir(target), path.join("skills", skill));
  manifest.installed_skills = manifest.installed_skills.filter(
    (s) => s !== skill,
  );
  return "removed";
}

function removeProfile(
  root: string,
  target: string,
  profileName: string,
  manifest: ReturnType<typeof readManifest> & {},
): { removed: boolean; skills: string[]; agents: string[] } {
  if (profileName === "core") {
    console.warn(
      chalk.yellow("  WARNING: Cannot remove core profile. Skipping."),
    );
    return { removed: false, skills: [], agents: [] };
  }

  // The command names what the user installed; workflows come with those profiles.
  const command = manifest.profile_command.split("+").filter(Boolean);
  // The manifest may hold a profile under the name it had when it was installed.
  const installedName = command.find((p) => sameProfile(p, profileName));
  if (!installedName) {
    const bringers = manifest.profiles.some((p) => sameProfile(p, profileName))
      ? ` It comes with another profile; remove that one instead.`
      : "";
    console.warn(
      chalk.yellow(`  WARNING: Profile '${profileName}' is not installed on its own.${bringers}`),
    );
    return { removed: false, skills: [], agents: [] };
  }

  const profilesDir = path.join(root, "profiles");
  if (!resolveProfile(profilesDir, installedName)) {
    console.warn(
      chalk.yellow(`  WARNING: Profile '${installedName}.yaml' not found.`),
    );
    return { removed: false, skills: [], agents: [] };
  }

  // What the profile brought, with its workflows, against what the rest still brings
  // (core included): only the difference goes.
  const profile = mergeProfiles(profilesDir, [installedName]);
  const remainingCommand = command.filter((p) => p !== installedName);
  const kept = mergeProfiles(profilesDir, remainingCommand);
  const sharedSkills = new Set(kept.skills);
  const sharedAgents = new Set(kept.agents);
  const sharedRules = new Set([...kept.rules.universal, ...kept.rules.gamedev]);

  const removedSkills: string[] = [];
  for (const skill of profile.skills) {
    if (sharedSkills.has(skill)) continue;
    const skillDir = path.join(configDir(target), "skills", skill);
    if (fs.existsSync(skillDir)) {
      moveToTrash(configDir(target), path.join("skills", skill));
      removedSkills.push(skill);
    }
    manifest.installed_skills = manifest.installed_skills.filter(
      (s) => s !== skill,
    );
  }

  const removedAgents: string[] = [];
  const claudeDir = configDir(target);
  for (const entry of profile.agents) {
    if (sharedAgents.has(entry)) continue;
    // A whole division still wanted by another active profile outranks this
    // granular entry: removing the file would break that profile.
    const { division } = parseAgentEntry(entry);
    if (isGranular(entry) && sharedAgents.has(division)) continue;

    if (removeAgentEntry(claudeDir, entry)) removedAgents.push(entry);
    manifest.installed_agents = manifest.installed_agents.filter(
      (a) => a !== entry,
    );
  }

  for (const rule of [
    ...profile.rules.universal,
    ...profile.rules.gamedev,
  ]) {
    if (sharedRules.has(rule)) continue;
    const ruleFile = path.join(configDir(target), "rules", `${rule}.md`);
    if (fs.existsSync(ruleFile)) {
      moveToTrash(claudeDir, path.join("rules", `${rule}.md`));
    }
    manifest.installed_rules = manifest.installed_rules.filter(
      (r) => r !== rule,
    );
  }

  if (profileName === "statusline") {
    const statuslineFile = path.join(configDir(target), "statusline.sh");
    if (fs.existsSync(statuslineFile)) {
      moveToTrash(claudeDir, "statusline.sh");
    }
    removeStatuslineFromSettings(configDir(target));
  }

  manifest.profiles = kept.loaded;
  manifest.profile_command = remainingCommand.join("+");

  return { removed: true, skills: removedSkills, agents: removedAgents };
}

function removeStatuslineFromSettings(claudeDir: string): void {
  const settingsPath = path.join(claudeDir, "settings.json");
  if (!fs.existsSync(settingsPath)) return;

  let settings;
  try {
    settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  } catch {
    console.warn(chalk.yellow("  WARNING: settings.json is not valid JSON; remove statusLine by hand."));
    return;
  }
  if (settings.statusLine) {
    delete settings.statusLine;
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n", "utf-8");
  }
}
