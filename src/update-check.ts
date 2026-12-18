import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { readManifest } from "./manifest.js";
import { skillIssueHome, getPackageVersion } from "./utils.js";
import { isGloballyInstalled, cliInvocation } from "./self-update.js";

/** Resolved per call, never cached in a const: see skillIssueHome(). */
function checkFile(): string {
  return path.join(skillIssueHome(), "last-check.json");
}
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours

const GITHUB_OWNER = "SebastianLuser";
const GITHUB_REPO = "Claude-Code-Arcane";
const GITHUB_BRANCH = "main";
const PACKAGE_NAME = "not-a-skill-issue";

/** Git object names, as stored in the manifest by SHA-stamped installs. */
const SHA_PATTERN = /^[0-9a-f]{7,40}$/i;

interface CheckResult {
  checked_at: string;
  local_version: string;
  remote_sha: string;
  update_available: boolean;
  /** Fields below are absent in caches written before the CLI check existed. */
  content_update_available?: boolean;
  cli_version?: string;
  latest_cli_version?: string;
  cli_update_available?: boolean;
}

/**
 * Compare two semver strings by their release parts. Returns >0 when `a` is
 * newer than `b`. Prereleases sort below the release they lead to, which is
 * enough to keep `2.6.0-rc.1` from being offered as an update over `2.6.0`.
 */
export function compareSemver(a: string, b: string): number {
  const release = (v: string) => v.trim().replace(/^v/, "").split(/[-+]/)[0];
  const parts = (v: string) =>
    release(v)
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);

  const [aMajor = 0, aMinor = 0, aPatch = 0] = parts(a);
  const [bMajor = 0, bMinor = 0, bPatch = 0] = parts(b);

  if (aMajor !== bMajor) return aMajor - bMajor;
  if (aMinor !== bMinor) return aMinor - bMinor;
  if (aPatch !== bPatch) return aPatch - bPatch;

  const aPre = /-/.test(a.trim());
  const bPre = /-/.test(b.trim());
  if (aPre !== bPre) return aPre ? -1 : 1;
  return 0;
}

/**
 * The remote content identity is a commit SHA, so only a SHA-shaped local
 * version can be compared against it.
 *
 * Manifests written by a bundled install record a semver instead, and a project
 * with no manifest at all records nothing. Both used to be compared against the
 * remote SHA directly, which can never match — that is why the notice fired on
 * every single command no matter how current the install was.
 */
export function isContentUpdateAvailable(
  localVersion: string,
  remoteSha: string,
): boolean {
  if (!SHA_PATTERN.test(localVersion)) return false;
  return !remoteSha.startsWith(localVersion) && !localVersion.startsWith(remoteSha);
}

/**
 * The cache is one file for the whole machine, but its answer depends on the
 * project it was computed in and on the CLI that wrote it. Reusing it for
 * another project, after `skill-issue update` changed this one, or after the CLI was
 * upgraded showed a stale "content update" notice for up to four hours.
 */
export function isCacheFresh(
  cached: Pick<CheckResult, "checked_at" | "local_version" | "cli_version">,
  localVersion: string,
  cliVersion: string,
  now = Date.now(),
): boolean {
  return (
    now - new Date(cached.checked_at).getTime() < CHECK_INTERVAL_MS &&
    cached.local_version === localVersion &&
    cached.cli_version === cliVersion
  );
}

export async function checkForUpdates(opts: {
  quiet?: boolean;
  force?: boolean;
} = {}): Promise<boolean> {
  try {
    const manifest = readManifest(process.cwd());
    const localVersion = manifest?.source_version ?? manifest?.arcane_version ?? "unknown";
    const cliVersion = getPackageVersion();

    const cached = readCachedCheck();
    if (cached && !opts.force && isCacheFresh(cached, localVersion, cliVersion)) {
      if (cached.update_available && !opts.quiet) {
        printUpdateNotice(cached);
      }
      return cached.update_available;
    }

    const [remoteSha, latestCli] = await Promise.all([
      getLatestCommitSha(),
      getLatestNpmVersion(),
    ]);

    const shortSha = remoteSha ? remoteSha.substring(0, 12) : (cached?.remote_sha ?? "");
    const contentUpdate = shortSha !== "" && isContentUpdateAvailable(localVersion, shortSha);
    const cliUpdate = latestCli !== null && compareSemver(latestCli, cliVersion) > 0;

    if (!remoteSha && latestCli === null) return false;

    const result: CheckResult = {
      checked_at: new Date().toISOString(),
      local_version: localVersion,
      remote_sha: shortSha,
      update_available: contentUpdate || cliUpdate,
      content_update_available: contentUpdate,
      cli_version: cliVersion,
      latest_cli_version: latestCli ?? undefined,
      cli_update_available: cliUpdate,
    };
    writeCachedCheck(result);

    if (result.update_available && !opts.quiet) {
      printUpdateNotice(result);
    }

    return result.update_available;
  } catch {
    return false;
  }
}

function printUpdateNotice(result: CheckResult): void {
  if (result.cli_update_available) {
    console.log(
      chalk.yellow(
        `\n  skill-issue CLI update: ${result.cli_version} → ${result.latest_cli_version}`,
      ),
    );
    const how = isGloballyInstalled()
      ? `  Run: npm install -g ${PACKAGE_NAME}@latest`
      : `  You are on an older CLI. Latest: ${PACKAGE_NAME}@${result.latest_cli_version}`;
    console.log(chalk.dim(how));
  }

  if (result.content_update_available ?? true) {
    console.log(
      chalk.yellow(
        `\n  skill-issue content update: ${result.local_version} → ${result.remote_sha}`,
      ),
    );
    console.log(
      chalk.dim(`  Run: ${cliInvocation()} update (--dry-run to preview)`),
    );
  }

  console.log("");
}

async function getLatestCommitSha(): Promise<string | null> {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/commits/${GITHUB_BRANCH}`,
      {
        headers: {
          "User-Agent": "skill-issue-cli",
          Accept: "application/vnd.github.v3+json",
        },
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!response.ok) return null;

    const data = (await response.json()) as { sha: string };
    return data.sha;
  } catch {
    return null;
  }
}

/**
 * Latest published version of the CLI itself. Without this the notice only ever
 * tracked content, so a CLI several minors behind never surfaced as stale — the
 * user kept installing new skills with a binary that could not read them.
 */
async function getLatestNpmVersion(): Promise<string | null> {
  try {
    const response = await fetch(
      `https://registry.npmjs.org/${PACKAGE_NAME}/latest`,
      {
        headers: { "User-Agent": "skill-issue-cli", Accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      },
    );

    if (!response.ok) return null;

    const data = (await response.json()) as { version?: string };
    return typeof data.version === "string" ? data.version : null;
  } catch {
    return null;
  }
}

function readCachedCheck(): CheckResult | null {
  try {
    const file = checkFile();
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf-8")) as CheckResult;
  } catch {
    return null;
  }
}

function writeCachedCheck(result: CheckResult): void {
  try {
    const file = checkFile();
    const dir = path.dirname(file);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(file, JSON.stringify(result, null, 2) + "\n");
  } catch {
    // ignore write failures
  }
}
