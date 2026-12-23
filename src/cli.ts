#!/usr/bin/env node

import { Command } from "commander";
import { installCommand } from "./commands/install.js";
import { addCommand } from "./commands/add.js";
import { removeCommand } from "./commands/remove.js";
import { listCommand } from "./commands/list.js";
import { statusCommand } from "./commands/status.js";
import { updateCommand } from "./commands/update.js";
import { cleanCommand } from "./commands/clean.js";
import { worktreeCommand } from "./commands/worktree.js";
import { globalCommand } from "./commands/global.js";
import { doctorCommand } from "./commands/doctor.js";
import { portabilityCommand } from "./commands/portability.js";
import { getPackageVersion } from "./utils.js";
import { checkForUpdates } from "./update-check.js";
import { envVar } from "./names.js";

const program = new Command();

program
  .name("skill-issue")
  .description(
    "skill-issue — Skills, agents, hooks and rules for Claude Code",
  )
  .version(getPackageVersion());

program
  .command("install [profile]")
  .description(
    "Install profiles (e.g., backend-typescript+agile). Without args, opens an interactive picker.",
  )
  .option("-t, --target <dir>", "Target project directory", process.cwd())
  .option("-n, --dry-run", "Show what would be installed without changing files")
  .option("-f, --force", "Overwrite without backup prompt")
  .option(
    "-s, --share-from <dir>",
    "Share hooks/docs from an existing skill-issue installation (e.g., main worktree)",
  )
  .option("--source <source>", "Content source: auto, github, or bundled", "auto")
  .option("--agent <agent>", "Coding agent to install for: claude, codex or antigravity", "claude")
  .action(async (profile: string | undefined, opts) => {
    await installCommand(profile, opts);
  });

program
  .command("add [items...]")
  .description(
    "Add skills or profiles. Use +profileName for profiles, skillName for individual skills. Without args, opens an interactive picker.",
  )
  .action(async (items: string[] = []) => {
    await addCommand(items);
  });

program
  .command("remove <items...>")
  .description(
    "Remove skills or profiles. Use +profileName for profiles, skillName for individual skills.",
  )
  .option(
    "--source <source>",
    "Content source: auto, github, or bundled. Defaults to the version recorded in the manifest.",
  )
  .action(async (items: string[], opts) => {
    await removeCommand(items, { source: opts.source });
  });

program
  .command("list")
  .description("List all available profiles and skills.")
  .action(async () => {
    await listCommand();
  });

program
  .command("portability [profiles...]", { hidden: true })
  .description("What the content would lose in Codex CLI: every profile, or the detail of the ones named.")
  .option("--json", "Print the full report as JSON")
  .option("--source <source>", "Content source: bundled, github, or auto", "bundled")
  .action(async (profiles: string[], opts) => {
    await portabilityCommand(profiles, { json: opts.json, source: opts.source });
  });

program
  .command("status")
  .description("Show current skill-issue installation status.")
  .action(async () => {
    await statusCommand();
  });

program
  .command("doctor")
  .description("Check that this project's skill-issue install works: hooks, settings, content, permissions, secrets.")
  .option("-t, --target <dir>", "Project directory", process.cwd())
  .action(async (opts) => {
    await doctorCommand(opts);
  });

program
  .command("update")
  .description(
    "Update everything: the global npm package + all registered skill-issue installations.",
  )
  .option("-q, --quiet", "Quiet mode for hook usage")
  .option("-n, --dry-run", "Show what would change without applying")
  .option("-f, --force", "Overwrite even locally modified files")
  .option("--here", "Update only the current repo (legacy per-repo behavior)")
  .option(
    "--to <version>",
    "Go to this version instead of the newest: a release (v3.6.0), a commit, or `previous`",
  )
  .option("--no-self-update", "Skip updating the global npm package")
  .option("--source <source>", "Content source: auto, github, or bundled", "auto")
  .action(async (opts) => {
    await updateCommand(opts);
  });

program
  .command("clean")
  .description("Remove skill-issue installation from current project.")
  .option("-f, --force", "Skip confirmation")
  .action(async (opts) => {
    await cleanCommand(opts);
  });

program
  .command("worktree <branch>")
  .description(
    "Create a git worktree with skill-issue pre-installed.",
  )
  .option(
    "-p, --profile <profile>",
    "Profile to install (inherits from current installation if omitted)",
  )
  .option("--path <dir>", "Custom worktree directory path")
  .option(
    "-b, --base <branch>",
    "Base branch for new branch (default: current HEAD)",
  )
  .option("--install-deps", "Install dependencies after creation")
  .option(
    "--isolate",
    "Apply worktree-isolation for Docker port deconfliction",
  )
  .option("-n, --dry-run", "Show what would be done without making changes")
  .option("--no-share", "Don't share hooks/docs from current installation")
  .action(async (branch: string, opts) => {
    await worktreeCommand(branch, opts);
  });

program
  .command("global")
  .description(
    "Install or manage global hooks (worktree-isolation auto-apply on SessionStart).",
  )
  .option("--remove", "Remove global hooks")
  .option("--status", "Show global hooks status")
  .action(async (opts) => {
    await globalCommand(opts);
  });

program.parse();

if (!envVar("SOURCE") && !process.env.VITEST) {
  checkForUpdates({ quiet: false }).catch(() => {});
}
