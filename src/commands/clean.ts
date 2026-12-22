import fs from "node:fs";
import chalk from "chalk";
import { clean } from "../installer.js";
import { manifestPath, readManifest } from "../manifest.js";
import { CLAUDE } from "../targets/index.js";
import { renderedInstalls } from "../targets/rendered.js";
import { TRASH_DIR } from "../utils.js";
import { NAMES } from "../names.js";

interface CleanOpts {
  force?: boolean;
}

export async function cleanCommand(opts: CleanOpts): Promise<void> {
  const target = process.cwd();
  const manifest = readManifest(target);
  const rendered = renderedInstalls(target);

  if (!manifest && rendered.length === 0) {
    console.log(chalk.yellow("No skill-issue installation found."));
    return;
  }

  console.log(chalk.bold("\nThis will remove:"));
  if (manifest) {
    console.log(`  - ${manifest.total_skills} skills in ${CLAUDE.configDir}/skills/`);
    console.log(`  - ${manifest.total_rules} rules in ${CLAUDE.configDir}/rules/`);
    console.log(
      `  - ${manifest.installed_agents?.length ?? 0} agent dirs in ${CLAUDE.configDir}/agents/`,
    );
    console.log("  - hooks/ directory");
    console.log("  - settings.json");
    console.log(`  - ${NAMES.manifest}`);
  }
  for (const { agent, manifest: installed } of rendered) {
    console.log(`  - ${agent.label}: ${installed.total_skills} skills in ${agent.skillsDir}/, the skill-issue block of ${agent.rulesItem}, agents, docs and hooks in ${agent.configDir}/`);
    console.log(`  - ${agent.label}: the guard in ${agent.hooksFile} and ${agent.configDir}/${NAMES.manifest}`);
  }

  if (!opts.force) {
    console.log(
      chalk.yellow("\n  Pass --force to confirm removal.\n"),
    );
    return;
  }

  for (const { agent, manifest: installed } of rendered) {
    const unwired = agent.clean(target, installed.content_hashes ?? {});
    fs.rmSync(manifestPath(target, agent), { force: true });
    console.log(`\n  [ok] Removed skill-issue for ${agent.label}; the files are in ${agent.configDir}/${TRASH_DIR}/`);
    if (!unwired) {
      console.log(chalk.yellow(`  [warn] ${agent.hooksFile} does not parse: take skill-issue's guard out of it by hand`));
    }
  }
  if (manifest) clean(target);
  console.log(
    chalk.green("\n  Run `npx not-a-skill-issue install` to reinstall.\n"),
  );
}
