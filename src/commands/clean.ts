import fs from "node:fs";
import chalk from "chalk";
import { clean } from "../installer.js";
import { manifestPath, readManifest } from "../manifest.js";
import { CLAUDE, CODEX } from "../targets/index.js";
import { cleanCodex, RULES_BLOCK } from "../targets/codex.js";
import { TRASH_DIR } from "../utils.js";
import { NAMES } from "../names.js";

interface CleanOpts {
  force?: boolean;
}

export async function cleanCommand(opts: CleanOpts): Promise<void> {
  const target = process.cwd();
  const manifest = readManifest(target);
  const codex = readManifest(target, CODEX);

  if (!manifest && !codex) {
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
  if (codex) {
    console.log(`  - Codex: ${codex.total_skills} skills in .agents/skills/, the skill-issue block of ${RULES_BLOCK}, agents, docs and hooks in ${CODEX.configDir}/`);
    console.log(`  - Codex: the guard in ${CODEX.configDir}/hooks.json and ${CODEX.configDir}/${NAMES.manifest}`);
  }

  if (!opts.force) {
    console.log(
      chalk.yellow("\n  Pass --force to confirm removal.\n"),
    );
    return;
  }

  if (codex) {
    const unwired = cleanCodex(target, codex.content_hashes ?? {});
    fs.rmSync(manifestPath(target, CODEX), { force: true });
    console.log(`\n  [ok] Removed skill-issue for Codex; the files are in ${CODEX.configDir}/${TRASH_DIR}/`);
    if (!unwired) {
      console.log(chalk.yellow(`  [warn] ${CODEX.configDir}/hooks.json does not parse: take skill-issue's guard out of it by hand`));
    }
  }
  if (manifest) clean(target);
  console.log(
    chalk.green("\n  Run `npx not-a-skill-issue install` to reinstall.\n"),
  );
}
