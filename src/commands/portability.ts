import path from "node:path";
import chalk from "chalk";
import { resolveContentSource, type SourcePreference } from "../content-source.js";
import { canonicalProfileName, listProfiles, resolveProfile } from "../profiles.js";
import {
  CODEX_LIMITS,
  SUPPORT_OF,
  levels,
  profileReport,
  type FindingCode,
  type ProfileReport,
} from "../portability.js";

interface PortabilityOpts {
  json?: boolean;
  source?: SourcePreference;
}

/**
 * What the content would lose in Codex CLI: every profile in one table, or the detail of
 * the profiles named. It reads the content next to this CLI unless told otherwise, and writes nothing.
 */
export async function portabilityCommand(profiles: string[], opts: PortabilityOpts = {}): Promise<void> {
  const source = await resolveContentSource({ source: opts.source ?? "bundled", quiet: true });
  const root = await source.getContentRoot();
  const profilesDir = path.join(root, "profiles");
  const asked = [...new Set(profiles.join("+").split("+").filter(Boolean).map(canonicalProfileName))];

  // mergeProfiles() skips a name it does not know, and what is left is a report on core.
  const unknown = asked.filter((name) => !/^[\w-]+$/.test(name) || !resolveProfile(profilesDir, name));
  if (unknown.length > 0 || (profiles.length > 0 && asked.length === 0)) {
    console.error(chalk.red(`No such profile: ${unknown.join(", ") || profiles.join(" ")}.`));
    process.exitCode = 1;
    return;
  }

  const reports =
    asked.length > 0
      ? [profileReport(root, asked)]
      : ["core", ...listProfiles(profilesDir).map((p) => p.name)].map((name) => profileReport(root, [name]));

  if (opts.json) {
    console.log(JSON.stringify({ limits: CODEX_LIMITS, reports }, null, 2));
  } else if (asked.length > 0) {
    printDetail(reports[0]);
  } else {
    printSummary(reports);
  }
}

const over = (value: number, limit: number) =>
  value > limit ? chalk.yellow(`${value} > ${limit}`) : `${value}`;

const against = (value: number, limit: number, unit: string) =>
  value > limit ? chalk.yellow(`${value} of ${limit} ${unit}, over`) : `${value} of ${limit} ${unit}`;

/** total [as they are | rewritten | with a loss | not working] */
function counted(report: ProfileReport, kind: "skills" | "agents" | "rules"): string {
  const count = levels(report, kind);
  const total = count.clean + count.translated + count.degraded + count.unsupported;
  return `${total} [${count.clean} | ${count.translated} | ${count.degraded} | ${count.unsupported}]`;
}

function printSummary(reports: ProfileReport[]): void {
  console.log(chalk.bold("\n=== Portability to Codex CLI, per profile (each with core) ===\n"));
  console.log(
    chalk.dim(
      "skills, agents, rules: total [as they are | rewritten | with a loss | not working].\n" +
        `catalog: characters of names and descriptions, floor ${CODEX_LIMITS.catalogChars}. ` +
        `AGENTS.md: bytes of always-on rules, limit ${CODEX_LIMITS.instructionsBytes}.\n` +
        "Every skill also loses allowed-tools, argument-hint and user-invocable: only its name and description are read.\n" +
        "So a skill that only lists Task, Agent or AskUserQuestion there is noted in the detail, not counted as a loss.\n",
    ),
  );
  for (const report of reports) {
    console.log(
      `  ${report.profile.padEnd(22)}` +
        ` skills ${counted(report, "skills")}`.padEnd(32) +
        ` agents ${counted(report, "agents")}`.padEnd(30) +
        ` rules ${counted(report, "rules")}`.padEnd(26) +
        ` catalog ${over(report.catalogChars, CODEX_LIMITS.catalogChars)}`.padEnd(22) +
        ` AGENTS.md ${over(report.instructionsBytes, CODEX_LIMITS.instructionsBytes)}`,
    );
  }
  console.log(chalk.dim("\n  Name profiles to see which pieces and why: portability <profile>[+<profile>]\n"));
}

function printDetail(report: ProfileReport): void {
  console.log(chalk.bold(`\n=== Portability to Codex CLI: ${report.profile} ===\n`));
  console.log(chalk.dim(`  Loaded: ${report.loaded.join(" + ")}\n`));
  for (const kind of ["skills", "agents", "rules"] as const) {
    const count = levels(report, kind);
    console.log(
      chalk.cyan(`${kind}:`) +
        ` ${count.clean} as they are, ${count.translated} rewritten, ` +
        `${count.degraded} with a loss, ${count.unsupported} not working`,
    );
    for (const [code, pieces] of Object.entries(report.findings[kind])) {
      const level = SUPPORT_OF[code as FindingCode];
      console.log(`  ${level.padEnd(11)} ${code} (${pieces.length}): ${pieces.map((p) => p.name).join(", ")}`);
      // What does not work is short and is the part someone has to fix: say where.
      if (level === "unsupported") {
        for (const piece of pieces) console.log(chalk.dim(`      ${piece.name}: ${piece.detail}`));
      }
    }
    console.log();
  }
  console.log(`Skill catalog: ${against(report.catalogChars, CODEX_LIMITS.catalogChars, "characters")}`);
  console.log(`AGENTS.md block: ${against(report.instructionsBytes, CODEX_LIMITS.instructionsBytes, "bytes")}`);
  console.log(
    `To translate: ${report.toTranslate.hooks} hooks, ${report.toTranslate.permissionRules} permission rules`,
  );
  if (report.omitted.length > 0) console.log(`No destination: ${report.omitted.join(", ")}`);
  console.log(chalk.dim("\n  --json has the reason for every piece.\n"));
}
