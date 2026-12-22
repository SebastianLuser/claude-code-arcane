import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getPackageRoot } from "../utils.js";

const ROOT = getPackageRoot();

/** Files that exist to talk about the old name. */
const BRIDGE_FILES = new Set([
  "CHANGELOG.md",
  "package-lock.json",
  "src/names.ts",
  "src/__tests__/rename-compat.test.ts",
  "src/__tests__/no-old-name.test.ts",
  "hooks/arcane-hook.mjs",
  "skills-selftest/agents/specialists/world-builder.md",
]);

/** Tokens that stay: names an earlier install wrote and data contracts. */
const KEPT_TOKENS: readonly RegExp[] = [
  /arcane_version/i,
  /arcane:(start|end)/,
  /arcane-(manifest|hooks?|trash|migration-backup)/,
  /^~?\/?\.arcane(\/.*)?$/,
  /^ARCANE_(HOME|SOURCE|FORMAT_WAIT_MS)$/,
  /^presentations\/(build_)?arcane/,
  /^\.?\/?arcane-hook\.mjs$/,
];

/** Where a bare `arcane` is the bin alias or the output style an earlier install selected. */
const BARE_ARCANE_FILES = new Set([
  "package.json",
  "README.md",
  "docs/USER-GUIDE.md",
  "src/commands/update.ts",
  "src/__tests__/install-command-name.test.ts",
  "src/__tests__/update-docs.test.ts",
  "maintainers/RELEASE-SETUP.md",
  "maintainers/bridge/claude-code-arcane/package.json",
]);

/** Where the old package name belongs: the bridge that is its last release, and how to publish it. */
const OLD_PACKAGE_FILES = new Set([
  "maintainers/RELEASE-SETUP.md",
  "maintainers/bridge/claude-code-arcane/bin.js",
  "maintainers/bridge/claude-code-arcane/package.json",
]);

function tracked(): string[] {
  return execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf-8" })
    .split("\n")
    .filter((f) => f && fs.existsSync(path.join(ROOT, f)) && !BRIDGE_FILES.has(f) && !/\.(png|pptx|ico)$/.test(f));
}

describe("the old name", () => {
  it("appears only where something from before the rename needs it", () => {
    const offenders: string[] = [];
    for (const file of tracked()) {
      const lines = fs.readFileSync(path.join(ROOT, file), "utf-8").split("\n");
      lines.forEach((line, i) => {
        for (const token of line.match(/[\w./~:-]*arcane[\w./:-]*/gi) ?? []) {
          if (KEPT_TOKENS.some((re) => re.test(token))) continue;
          if (/claude-code-arcane/i.test(token) && OLD_PACKAGE_FILES.has(file)) continue;
          if (/^arcane$/i.test(token) && BARE_ARCANE_FILES.has(file)) continue;
          offenders.push(`${file}:${i + 1}: ${token}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
