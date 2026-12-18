import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The docs told 133 different times to run `npx skill-issue install ...`. npx
 * resolves the *package* name, and this package is published as
 * not-a-skill-issue; `arcane` on npm is an unrelated MVC framework whose bin is
 * called `arce`, so the documented command downloaded a stranger's package and
 * then failed with "could not determine executable to run".
 *
 * The confusing part is that bare `arcane` IS right once installed globally,
 * because that is the bin name. Only the npx form has to carry the package name.
 *
 * CHANGELOG is exempt: its entries are generated release notes quoting old
 * commit messages, and they get regenerated on the next release anyway.
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// This file is exempt from its own rule: explaining the wrong form requires
// writing it. CHANGELOG is exempt because it quotes old commit messages.
const EXEMPT = new Set(["CHANGELOG.md", "install-command-name.test.ts"]);
const SEARCHED = ["README.md", "CLAUDE.md", "package.json", "docs", "src"];

function walk(relative: string, out: string[]): void {
  const full = path.join(repoRoot, relative);
  if (!fs.existsSync(full)) return;
  const stat = fs.statSync(full);
  if (stat.isFile()) {
    out.push(relative);
    return;
  }
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "__pycache__") continue;
    walk(path.join(relative, entry.name), out);
  }
}

describe("documented install command names the published package", () => {
  it("no file instructs `npx arcane`", () => {
    // Arrange
    const files: string[] = [];
    for (const entry of SEARCHED) walk(entry, files);

    // Act
    const offenders = files
      .filter((f) => !EXEMPT.has(path.basename(f)))
      .filter((f) => /\.(md|ts|json|py|sh|ya?ml)$/.test(f))
      .filter((f) => /npx arcane(?!-|\w)/.test(fs.readFileSync(path.join(repoRoot, f), "utf-8")));

    // Assert
    expect(offenders, `these still say "npx arcane": ${offenders.join(", ")}`).toEqual([]);
  });

  it("the package name the docs use is the one package.json publishes", () => {
    // Arrange
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf-8"));
    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf-8");

    // Act
    const documented = readme.match(/npx ([a-z0-9@/-]+) install/);

    // Assert
    expect(documented, "README no longer shows an npx install line").toBeTruthy();
    expect(documented![1]).toBe(pkg.name);
  });

  it("bare `arcane` stays the bin name, so the global form keeps working", () => {
    // Arrange
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf-8"));

    // Assert: if this ever changes, every `skill-issue <cmd>` in the docs is wrong
    // too, which is a much larger edit than the npx form.
    expect(Object.keys(pkg.bin)).toEqual(["skill-issue", "arcane"]);
  });
});

/**
 * The mirror image of the bug above, and the one a global install hides.
 *
 * `arcane` is the bin name, so it only exists on PATH after `npm i -g`. The
 * README installs with npx, so most users never have it — and every update
 * notice hardcoded "Run: skill-issue update". On the maintainer's machine that reads
 * fine; a first-time user who copies it gets `'arcane' is not recognized` and
 * gives up on the update. `printUpdateNotice` already guarded the CLI line with
 * isGloballyInstalled() and left the content line bare, which is exactly how
 * this survived review.
 *
 * Runtime messages now go through cliInvocation(); `self-update.ts` owns the
 * literal and is the only file allowed to spell it.
 */
describe("runtime messages do not tell users to run a bin they may not have", () => {
  // Prose that merely names the command ("the `skill-issue install` picker") is fine —
  // only text the user is expected to type back is a problem.
  const TYPE_THIS_BACK =
    /[Rr]un:?\s*[`'"]?arcane\s+(install|update|add|remove|status|list|clean|global|worktree)/;
  // self-update.ts defines cliInvocation(); the test file quotes the bad form to
  // explain it. CHANGELOG quotes old commit messages and gets regenerated.
  const OWNS_THE_LITERAL = new Set([
    "self-update.ts",
    "install-command-name.test.ts",
    "CHANGELOG.md",
  ]);

  it("no shipped message hardcodes bare `arcane <command>`", () => {
    // Arrange
    const files: string[] = [];
    for (const entry of ["src", "hooks", "skills", "profiles", "output-styles"]) {
      walk(entry, files);
    }

    // Act
    const offenders = files
      .filter((f) => !OWNS_THE_LITERAL.has(path.basename(f)))
      .filter((f) => /\.(md|ts|json|py|sh|ya?ml)$/.test(f))
      .filter((f) => TYPE_THIS_BACK.test(fs.readFileSync(path.join(repoRoot, f), "utf-8")));

    // Assert
    expect(
      offenders,
      `these tell the user to run bare \`arcane\`, which npx users do not have: ${offenders.join(", ")}`,
    ).toEqual([]);
  });
});
