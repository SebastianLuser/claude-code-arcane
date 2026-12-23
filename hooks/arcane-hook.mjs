#!/usr/bin/env node
/**
 * Every hook an event needs, in one process.
 *
 * Claude Code starts a process for each hook it runs, and on Windows a start costs
 * 0.2-1.5 s at rest and several seconds on a loaded machine. Each Bash command used
 * to start seven: guard.sh and its node, validate-commit.sh with a second guard.sh and
 * node, and session-watch.sh with its node after the call. One handler per event:
 *
 *   pre-tool    PreToolUse, waits    the guard, the commit checks, logging a file edit
 *   post-tool   PostToolUse, async   the session watch and the skill frontmatter check
 *   stop        Stop, waits          the session log, the worktree exit check, formatting
 *   stop-check  Stop, asyncRewake    the type check; exit 2 wakes Claude with the errors
 *
 * The settings.json command is the same text in the global install and in every
 * project, so Claude Code runs it once when both list it. It runs the global copy
 * whenever there is one, so a cloned repository never gets its own code run by the
 * user's global hooks. What to run follows the project: its .claude/skill-issue-hooks.json
 * when it has one (data, never code), else this install's; the hook ids its profiles
 * list. Without either list only the guard runs.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STARTED = Date.now();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS = process.platform === "win32";
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);
const FILE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

/** The hook ids to run: the project's list when it has one, else this install's. */
export function enabledHooks(hooksDir = HERE, project = process.env.CLAUDE_PROJECT_DIR) {
  const names = ["skill-issue-hooks.json", "arcane-hooks.json"];
  const lists = [project && path.join(project, ".claude"), path.join(hooksDir, "..")]
    .filter(Boolean)
    .flatMap((dir) => names.map((name) => path.join(dir, name)));
  for (const file of lists) {
    try {
      const data = JSON.parse(fs.readFileSync(file, "utf-8"));
      if (Array.isArray(data.hooks)) return new Set(data.hooks.filter((id) => typeof id === "string"));
    } catch {
      // Not there or not valid: the next one.
    }
  }
  // No list: the guard alone, the one hook that protects.
  return new Set(["guard.sh"]);
}

const normcase = (p) => (WINDOWS ? path.resolve(p).toLowerCase() : path.resolve(p));

/** Nearest folder from `start` up that holds a `.git` file or folder. */
function checkoutRoot(start) {
  let current = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(current, ".git"))) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

// --- pre-tool ------------------------------------------------------------------

/**
 * What validate-commit.sh checked: an empty commit message, and staged 3D exports
 * when the blender profile ships its validator. --no-verify is the guard's.
 */
export async function commitProblem(command, cwd, skillsDir = path.join(".claude", "skills")) {
  if (!command.includes("git commit")) return null;
  if (command.includes('-m ""')) return "empty commit message not allowed";

  const validator = path.join(cwd, skillsDir, "blender-export", "scripts", "validate_gltf.py");
  if (!fs.existsSync(validator)) return null;
  const staged = spawnSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACM"], { cwd, encoding: "utf-8" });
  const files = (staged.stdout ?? "").split(/\r?\n/).filter((f) => /\.(glb|gltf)$/i.test(f));
  if (!files.length) return null;
  const { which } = await import("./session-watch.mjs");
  const python = which("python3") ?? which("python");
  if (!python) return null;
  const failed = [];
  for (const file of files) {
    if (!fs.existsSync(path.join(cwd, file))) continue;
    const result = spawnSync(python, [validator, file], { cwd, encoding: "utf-8" });
    if (result.status !== 0) failed.push(((result.stdout ?? "") + (result.stderr ?? "")).trim());
  }
  if (!failed.length) return null;
  return "staged 3D exports fail validation.\n" + failed.join("\n")
    + "\nFix it in Blender and re-export (see /blender-export), or unstage the file";
}

/** The files an apply_patch patch adds, updates, deletes or moves to. */
export function patchFiles(patch) {
  const files = [];
  for (const line of String(patch ?? "").split(/\r?\n/)) {
    const found = /^\*\*\* (?:(?:Add|Update|Delete) File|Move to): (.+)$/.exec(line);
    if (found) files.push(found[1].trim());
  }
  return files;
}

/**
 * A Codex PreToolUse payload as the tool calls the guard knows. Codex names every shell
 * `Bash`; on Windows it may be PowerShell or a bash, so the command is read both ways.
 * It edits files with one `apply_patch` call whose patch can touch several files: each
 * becomes an Edit of that file.
 */
export function codexCalls(payload, platform = process.platform) {
  const tool = payload.tool_name ?? "";
  if (tool === "apply_patch") {
    return patchFiles(payload.tool_input?.command).map((file) => ({ ...payload, tool_name: "Edit", tool_input: { file_path: path.resolve(payload.cwd ?? "", file) } }));
  }
  if (tool === "Bash" && platform === "win32") return [payload, { ...payload, tool_name: "PowerShell" }];
  return [payload];
}

/**
 * An Antigravity PreToolUse payload as the tool call the guard knows; null for a tool it
 * does not judge. `run_command` may run in PowerShell or a bash, so on Windows both readings.
 */
export function antigravityCalls(payload, platform = process.platform) {
  const { name, args = {} } = payload.toolCall ?? {};
  const call = (tool_name, tool_input) => ({ cwd: payload.cwd, tool_name, tool_input });
  if (name === "run_command") {
    const input = { command: args.CommandLine ?? "" };
    return platform === "win32" ? [call("Bash", input), call("PowerShell", input)] : [call("Bash", input)];
  }
  if (name === "write_file" || name === "edit_file") {
    return [call("Edit", { file_path: args.Path ? path.resolve(payload.cwd ?? "", args.Path) : "" })];
  }
  return [];
}

async function preTool(payload, enabled, project, host = "claude") {
  const { decide } = await import("./guard.mjs");
  const codex = host === "codex";
  let [decision, reason] = ["", ""];
  const antigravity = host === "antigravity";
  const calls = codex ? codexCalls(payload) : antigravity ? antigravityCalls(payload) : [payload];
  for (const call of calls) {
    const [d, r] = decide(call);
    if (d && decision !== "deny" && (d === "deny" || !decision)) [decision, reason] = [d, r];
  }
  let source = "Arcane guard";
  // Unless the guard already denies: the commit checks used to be their own hook, and
  // their block beat the guard's ask, so approving an ask never skipped them.
  const [first = {}] = calls;
  if (decision !== "deny" && enabled.has("validate-commit.sh") && SHELL_TOOLS.has(first.tool_name ?? "")) {
    let problem = null;
    try {
      const skills = host === "claude" ? undefined : path.join(".agents", "skills");
      const cwd = host === "claude" ? payload.cwd || process.cwd() : project;
      problem = await commitProblem(first.tool_input?.command ?? "", cwd, skills);
    } catch {
      // A check that breaks must not drop the guard's answer.
    }
    if (problem) [decision, reason, source] = ["deny", problem, "Arcane commit check"];
  }
  // Codex has no ask: a hook that answers it is ignored, so what needs the user is blocked.
  if (codex && decision === "ask") {
    [decision, reason] = ["deny", `${reason}; Codex cannot ask from a hook, so ask the user to run or approve it`];
  }
  // An edit the guard lets through is logged now, before the tool runs: see recordEdit().
  const watched = enabled.has("session-watch.sh post-tool") || enabled.has("session-watch.sh stop");
  if (decision !== "deny" && watched && FILE_TOOLS.has(payload.tool_name ?? "")) {
    try {
      const { recordEdit } = await import("./session-watch.mjs");
      recordEdit(payload, project);
    } catch {
      // The log is a convenience; the guard's answer still goes out.
    }
  }
  if (!decision) return;
  if (antigravity) {
    // `ask` does not stop a command an allow rule covers; `force_ask` does.
    answerAntigravity(decision === "ask" ? "force_ask" : decision, `${source}: ${reason}.`);
    return;
  }
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: decision,
      permissionDecisionReason: `${source}: ${reason}.`,
    },
  }) + "\n");
}

/**
 * The project a translated install protects: the folder holding `.codex/` or `.agents/`.
 * The payload's `cwd` is where the agent was started, which may be a subfolder.
 */
const installRoot = () => path.resolve(HERE, "..", "..");

const answerAntigravity = (decision, reason) => process.stdout.write(JSON.stringify({ decision, reason }) + "\n");

/** Antigravity runs the call when a hook fails, so a guard that breaks denies instead. */
async function antigravityPreTool() {
  try {
    const payload = JSON.parse(fs.readFileSync(0, "utf-8"));
    const project = installRoot();
    process.env.CLAUDE_PROJECT_DIR = project;
    await preTool(payload, enabledHooks(HERE, null), project, "antigravity");
  } catch (error) {
    answerAntigravity("deny", `Arcane guard failed (${error.message}); run it yourself or fix the install.`);
  }
}

// --- post-tool -----------------------------------------------------------------

/** What validate-skill-change.sh warned about: a SKILL.md written without frontmatter. */
export function skillWarning(payload) {
  if (!["Write", "Edit"].includes(payload.tool_name ?? "")) return null;
  const file = payload.tool_input?.file_path ?? "";
  if (!/\/skills\/.+\/skill\.md$/i.test(file.replace(/\\/g, "/"))) return null;
  let head;
  try {
    head = fs.readFileSync(file, "utf-8").split(/\r?\n/).slice(0, 3);
  } catch {
    return null;
  }
  return head.includes("---") ? null : `The skill file ${file} may be missing its frontmatter.`;
}

async function postTool(payload, enabled, project) {
  const warnings = [];
  if (enabled.has("session-watch.sh post-tool")) {
    const { postTool: watch } = await import("./session-watch.mjs");
    warnings.push(...watch(payload, project));
  }
  if (enabled.has("validate-skill-change.sh")) {
    const warning = skillWarning(payload);
    if (warning) warnings.push(warning);
  }
  if (!warnings.length) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "Arcane session watch: " + warnings.join(" ") },
  }) + "\n");
}

// --- stop ----------------------------------------------------------------------

/** What session-stop.sh did: one line in the session log, when the project keeps one. */
function logStop(cwd) {
  const dir = path.join(checkoutRoot(cwd) ?? cwd, ".claude", "session-state");
  if (!fs.existsSync(dir)) return;
  // Claude creates the folder the first time it writes there; keep it out of commits.
  const ignore = path.join(dir, ".gitignore");
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, "*\n");
  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  fs.appendFileSync(path.join(dir, "sessions.log"), `[${stamp}] Session stopped\n`);
}

/**
 * What worktree-stop.sh did. When a session that entered a worktree with
 * EnterWorktree ends a turn there with everything committed, block the stop once per
 * commit and ask Claude to leave with ExitWorktree (keep), or to say the task goes on.
 * Outside `.claude/worktrees/` it returns before starting git.
 */
export function worktreeExit(payload, sessionDir, cwd) {
  if (payload.stop_hook_active || !sessionDir) return null;
  // The checkout the session started in, also when it started in a subdirectory.
  const project = checkoutRoot(sessionDir) ?? sessionDir;
  const base = normcase(path.join(project, ".claude", "worktrees")) + path.sep;
  if (!(normcase(cwd) + path.sep).startsWith(base)) return null;
  const top = checkoutRoot(cwd);
  if (!top || !(normcase(top) + path.sep).startsWith(base)) return null;

  // One git call: the porcelain v2 header carries the commit and the branch.
  const status = spawnSync("git", ["status", "--porcelain=v2", "--branch"], { cwd: top, encoding: "utf-8" });
  if (status.status !== 0) return null;
  const lines = (status.stdout ?? "").split(/\r?\n/).filter(Boolean);
  if (lines.some((l) => !l.startsWith("#"))) return null;
  const header = (key) => lines.find((l) => l.startsWith(`# branch.${key} `))?.slice(`# branch.${key} `.length);
  const head = header("oid");
  const branch = header("head") ?? "HEAD";
  if (!head) return null;

  const dir = path.join(project, ".claude", "session-state");
  const marker = path.join(dir, ".worktree-stop");
  const stamp = `${top} ${head}`;
  try {
    if (fs.readFileSync(marker, "utf-8").trim() === stamp) return null;
  } catch {
    // First stop in this worktree.
  }
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, ".gitignore"))) fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
  fs.writeFileSync(marker, stamp + "\n");
  return {
    decision: "block",
    reason: `You are still inside the worktree ${top.replace(/\\/g, "/")} (branch ${branch}) and its changes are committed. `
      + "If the task is finished, push the branch if the task included pushing, then leave with ExitWorktree "
      + "(action: keep) and tell the user the worktree path and branch. If the task continues, say so in one line and stop.",
  };
}

async function stop(payload, enabled, project) {
  const cwd = payload.cwd || process.cwd();
  if (enabled.has("session-stop.sh")) logStop(cwd);
  const block = enabled.has("worktree-stop.sh") ? worktreeExit(payload, process.env.CLAUDE_PROJECT_DIR, cwd) : null;
  if (enabled.has("session-watch.sh stop")) {
    const { formatPending } = await import("./session-watch.mjs");
    formatPending(payload, project);
  }
  if (block) process.stdout.write(JSON.stringify(block) + "\n");
}

async function stopCheck(payload, enabled, project) {
  if (!enabled.has("session-watch.sh stop")) return;
  const { checkPending } = await import("./session-watch.mjs");
  const message = await checkPending(payload, project, undefined, STARTED);
  if (!message) return;
  // asyncRewake: exit 2 wakes Claude, even after the turn ended, with stderr as a reminder.
  process.stderr.write(message + "\n");
  process.exitCode = 2;
}

// --- entry point ---------------------------------------------------------------

const MODES = { "pre-tool": preTool, "post-tool": postTool, stop, "stop-check": stopCheck };

export async function main() {
  if (process.argv[3] === "--antigravity") return antigravityPreTool();
  const handler = MODES[process.argv[2] ?? ""];
  if (!handler) return;
  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(0, "utf-8") || "{}");
  } catch {
    return;
  }
  const host = process.argv[3] === "--codex" ? "codex" : "claude";
  if (host === "codex") {
    // Patch paths are relative to where Codex runs; the guard judges them against the project.
    process.env.CLAUDE_PROJECT_DIR = installRoot();
  }
  const project = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  // A Codex install has one list, beside its hooks: a Claude Code project's list is not its own.
  await handler(payload, host === "codex" ? enabledHooks(HERE, null) : enabledHooks(), project, host);
}

// By name, not path: in a worktree hooks/ is a symlink, and Node reports the real path.
if (process.argv[1] && path.basename(process.argv[1]) === path.basename(fileURLToPath(import.meta.url))) {
  main().catch(() => {
    // A hook bug must never break the user's tool call or turn.
    process.exitCode = 0;
  });
}
