import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { CLAUDE, configDir, regexLiteral } from "../targets/index.js";
import { hookCommand } from "../hook-commands.js";
import { RELATIVE_STATUSLINE_COMMAND } from "../utils.js";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return dir === SRC && ["__tests__", "targets"].includes(entry.name) ? [] : sourceFiles(file);
    return entry.name.endsWith(".ts") ? [file] : [];
  });
}

describe("agent target", () => {
  it("keeps what a Claude Code install has always written", () => {
    expect(configDir("/proj")).toBe(path.join("/proj", ".claude"));
    expect(RELATIVE_STATUSLINE_COMMAND).toBe("bash .claude/statusline.sh");
    expect(hookCommand("skill-issue-hook.mjs", "pre-tool")).toBe(
      'h=.claude/hooks/skill-issue-hook.mjs; [ -f "$HOME/$h" ] && h="$HOME/$h" || h="$CLAUDE_PROJECT_DIR/$h"; node "$h" pre-tool',
    );
  });

  it("escapes a folder name for a RegExp", () => {
    expect(new RegExp(`^${regexLiteral(CLAUDE.configDir)}$`).test(".claude")).toBe(true);
    expect(new RegExp(`^${regexLiteral(CLAUDE.configDir)}$`).test("xclaude")).toBe(false);
  });

  // A path written by hand works for Claude Code and silently breaks every other agent.
  it("is the only place in the installer that names the config folder", () => {
    const offenders = sourceFiles(SRC).flatMap((file) =>
      fs
        .readFileSync(file, "utf-8")
        .split("\n")
        .map((line, i) => ({ line: line.trim(), where: `${path.relative(SRC, file)}:${i + 1}` }))
        .filter(({ line }) => !/^(\/\/|\*|\/\*)/.test(line) && /\.claude\b/.test(line))
        .map(({ where }) => where),
    );
    expect(offenders).toEqual([]);
  });
});
