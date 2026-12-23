# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Not a Skill Issue

Configuration repo: skills, agents, hooks and rules for Claude Code. Installed with `npx not-a-skill-issue install <profile>`.

Almost the whole repo is **content** (Markdown + Bash + Python) that is copied into the `.claude/` of the user's project. `src/` is the TypeScript installer that decides what to copy — the only code with a build and a typecheck.

## Commands

```bash
npm run build                     # tsup src/cli.ts -> dist/cli.js
npm test                          # vitest, src/__tests__/** only
npx vitest run src/__tests__/installer.test.ts        # one file
npx vitest run -t "test name"                         # one test
npx tsc --noEmit                  # typecheck (separate CI job)
npm run test:skills               # Python specs for skill scripts (tests/)
python -m compileall -q skills    # syntax gate over every shipped script
for f in hooks/*.sh skills/*/hooks/*.sh; do bash -n "$f"; done   # hook lint
for f in hooks/*.mjs skills/*/scripts/*.mjs; do node --check "$f"; done   # lint for what runs on Node
```

Try the CLI by hand **always isolated**:

```bash
SKILL_ISSUE_SOURCE=bundled SKILL_ISSUE_HOME=/tmp/skill-issue-test node dist/cli.js install backend-typescript --target /tmp/proj --dry-run
```

`SKILL_ISSUE_SOURCE=bundled` uses the working tree instead of downloading content from GitHub. `SKILL_ISSUE_HOME` redirects `~/.skill-issue`: that is where the **registry** (`installations.json`) lives, and `skill-issue update` without `--here` rewrites **every** installation registered on the machine. Without isolation, a test or a manual try deploys the working tree over real repos. `vitest.config.ts` pins `SKILL_ISSUE_SOURCE` and `SKILL_ISSUE_HOME`, the old names the code still reads, for the suite — do not remove that.

## Architecture

**Content source** (`content-source.ts`, `cache.ts`): content does not necessarily come from the working tree. `resolveContentSource()` picks `bundled` (local npm package), `github` (tarball of main, cached in `~/.skill-issue/cache/<version>`) or `cache`, in that fallback order. `remove` and `update` use `resolveContentSourceForVersion()` to read the definitions of the **installed version**: if a profile grew since then, resolving "auto" would delete the wrong set. `update --to` resolves through `resolveContentSourceAt()`, which never falls back, and keeps what it downloads in `~/.skill-issue/versions/`: `cache/` holds heads of main only, because its newest entry is the offline fallback.

**Profiles** (`profiles/*.yaml` → `profiles.ts`): declarative, all equal (no base/addon), combined with `+`, `core.yaml` always loaded first. `mergeProfiles()` dedupes skills, rules, agents and permissions. **Nothing is installed unless some profile lists it.** Renaming a profile needs a `PROFILE_RENAMES` entry and a bridge file under the old name (`renamed_to:`): `skill-issue update` downloads content from `main` but runs with the already installed CLI code, and a CLI older than the rename only finds the old name; without the bridge it sends that profile's skills to the trash.

**Installer** (`installer.ts`): copies `skills/ rules/ agents/ hooks/ output-styles/` into the target's `.claude/` (after a backup to `.claude.bak/`), and from `docs/` only what something installed names as `.claude/docs/<path>` (`referencedDocs()` in `content-hash.ts`; the rest stays in the repo); writes `settings.json` (permissions + hooks + statusline) and `skill-issue-manifest.json` with the `content_hashes` of what it installed.

**Update** (`commands/update.ts`): a three-way comparison — manifest hash vs. file on disk vs. source — that decides `update` / `skip-unchanged` / `skip-customized` (you edited it; untouched unless `--force`) / `conflict` (both diverged: backup and apply) / `add` / `remove` (goes to `.claude/.skill-issue-trash/`, never `rm`) / `keep-foreign`. Deleting is the only decision that needs the manifest: "not in the source" means *outdated*, not *foreign*. What the installer writes but `computeSourceHashes()` does not model — `_templates`, agents from granular entries, `statusline.sh`, output styles — is refreshed in `syncUnhashedFiles()`, not through the hashed plan. `docs/` does go through the plan, file by file; with a manifest older than that, only the documents in `RETIRED_DOCS` are deleted and the rest of `.claude/docs/` is treated as the user's.

**Worktrees** (`worktree.ts`): `hooks/` and `docs/` are shared by symlink from the main worktree; `skills/ agents/ rules/` are copied so they can diverge per branch.

**Coding agents** (`targets/`): `install --agent codex` renders the skills for Codex CLI into `.agents/skills/` (Markdown paths rewritten, a note where a skill relies on Claude Code), the docs into `.agents/docs/`, the agents as TOML roles into `.codex/agents/<division>/`, and the always-on rules into a block of `AGENTS.md` between `<!-- arcane:start -->` and `<!-- arcane:end -->` (rules scoped with `paths:` are left out), with its own manifest in `.codex/`. That block is the rules bucket's one item, `AGENTS.md`. `update` sends that install through the same three-way plan from a staging copy; `remove`, `doctor` and `clean` handle it too (`clean` moves the files to `.codex/.skill-issue-trash/`, takes the block out of `AGENTS.md` and the guard out of `hooks.json`). Hooks: only the guard, as `.codex/hooks/*.mjs` (a hashed bucket) wired into `.codex/hooks.json` next to the user's own entries; `skill-issue-hook.mjs pre-tool --codex` reads each `apply_patch` file as an Edit and answers `deny` where Claude Code would ask, because Codex has no ask. Codex runs project hooks only after the user trusts them in `/hooks`. `--agent antigravity` renders everything into `.agents/`: the same skills and docs as Codex, byte for byte (a shared file leaves only when no manifest names it), one rule per file in `.agents/rules/` (`agy` cuts an instructions file past 24,000 bytes, so it gets no AGENTS.md block), flat subagents in `.agents/agents/`, and the guard in `.agents/hooks.json`, run with `--antigravity` from `.agents/`, which answers `force_ask` where Claude Code would ask and `deny` when it fails.

**Agents** (`agent-entries.ts`): an `agents:` entry in a profile names a whole division (`game`, 32 agents) or a single agent (`game/qa-lead`). The granular form exists so wanting one agent does not drag in 32.

## Invariants that fail the tests

These are the ones that are hard to find by hand — all live in `src/__tests__/`:

- **`doc-counts.test.ts`**: adding or deleting a skill, agent, rule or hook breaks the counts written in `README.md` (headline + tree), `docs/USER-GUIDE.md`, `docs/agent-hierarchy.md`, `docs/directory-structure.md` (total **and** per division) and `docs/SKILLS-CATALOG.md` (intro, declared coverage and every `## X (N skills)` header). Fix the doc, not the test.
- **`skill-static.test.ts`**: every skill has the 5 frontmatter fields (`name` equal to its folder), `##` sections when longer than 40 lines, and an entry in `skills-selftest/catalog.yaml` with a category. A skill that judges something (audit, review, check) carries `verdict:` in the catalog with its values, and the skill must keep defining them.
- **`profiles.test.ts`**: every old name in `PROFILE_RENAMES` has its bridge file identical to the new profile. Editing a renamed profile means editing its bridge too.
- **`agents-integrity.test.ts`**: frontmatter may only declare fields Claude Code actually reads; `agent:` requires `context: fork`, that the agent exists and that it is reachable from every profile shipping that skill; each agent's `skills:` and delegations must resolve to files on disk. The `KNOWN_DEAD_REFS` allowlist **only shrinks**: a new dead reference is a failing test, not one more line.
- **`agent-specs.test.ts`**: the specs in `skills-selftest/` must match the agent's model tier and division, and coverage cannot drop.
- **`skill-specs.test.ts`**: every spec in `skills-selftest/skills/` must name a skill that exists in `skills/`. Deleting a skill means deleting its spec.
- **`portability.test.ts`**: `KNOWN_UNSUPPORTED` lists the skills that do not work outside Claude Code as shipped: code that names `.claude/`, or hooks of their own. It **only shrinks**: a new skill script that hard-codes the folder is a failing test. `node dist/cli.js portability [profile]`, a hidden command, prints what each profile would lose in Codex CLI. A section of a skill that uses AskUserQuestion or starts a subagent (also by naming a shipped agent) carries the matching `FALLBACK` sentence of `src/portability.ts` under its heading, so the skill works where the tool is missing; a section without it fails the test.
- **`language.test.ts`**: repo content is English. A line of Spanish prose anywhere (outside code blocks and inline code) fails the test; besides function words it knows ~4,400 Spanish content words learned from the translation (`spanish-words.es.json`). Words a script needs in one language go in a `*.<lang>.json` pack next to it, which the test exempts.
- **`tests/repo/test_python_floor.py`**: the Python floor is 3.9, so a skill script with `X | Y` annotations needs `from __future__ import annotations` (it compiles on 3.9 but fails on import).

## Adding content

`/skill-issue-author skill <name>` or `/skill-issue-author profile <name>` does a skill or a profile with all of the below, from this repo.

| What | Where | Also |
|---|---|---|
| Skill | `skills/<name>/SKILL.md` | list it in the profile YAML(s), in `docs/SKILLS-CATALOG.md` and in `skills-selftest/catalog.yaml` |
| Contributor-only skill | `maintainers/skills/<name>/SKILL.md` (npm never ships it) | an identical copy in `.claude/skills/<name>/` and an entry in `skills-selftest/catalog.yaml`; no profile, no `docs/SKILLS-CATALOG.md` row, no doc counts |
| Agent | `agents/<division>/<name>.md` | `docs/agent-hierarchy.md` + `docs/directory-structure.md` |
| Rule | `rules/<name>.md` or `rules/gamedev/<name>.md` | the profile's `rules.universal` / `rules.gamedev` |
| Hook | a part of `hooks/arcane-hook.mjs` (or `hooks/<name>.sh` for SessionStart, sourced by `session-start.sh`) | the profile's `hooks:` (usually `core.yaml`) and the handler's `ids` in `HANDLERS` (`src/hook-commands.ts`): one handler per event, never one process per hook |

## Stack

TypeScript (CLI installer) + Markdown (skills, agents, rules, docs) + Bash (hooks) + Python (skill scripts/helpers). QA: `skills-selftest/`. Skills: `skills/`. Profiles: `profiles/*.yaml`.

The runtime context picks the language: **TS only in `src/`** (it has a build and a typecheck), **Bash in hooks** (and build-free `.mjs` for logic that does not fit Bash), **stdlib-only Python in `skills/*/scripts/`** (copied into the user's project and run without a build). Another language only when a required dependency imposes it, justified in the SKILL.md. Details and current cases: `docs/coding-standards.md`.

## Rules

- **Everything in this repo is English**: skills, agents, rules, docs, code, comments, script output and data contracts. Claude replies in the language the user writes in, whatever language a skill is written in (`rules/user-language.md` ships that to every project). Language-specific data (detection patterns, lexicons) lives in `*.<lang>.json` packs.
- Commits in English (conventional commits).
- Run `/skill-test` before committing changes to skills.
- Collaborative cycle: Question → Options → Decision → Draft → Approval.
- Release: `semantic-release` on every push to main. The commit type sets the version — do not edit `version` in `package.json` or `CHANGELOG.md` by hand.
- Full catalog: `docs/SKILLS-CATALOG.md`.

## References

- **Educabot projects:** Project_T, Scholar Duel, VR Game, Alizia-BE, Tich, TUNI, Vigia
- **ClickUp:** Project_T (90138713959), VR Game (901313710103), Scholar Duel (901313710122)
- **Jira:** ALZ (Alizia), TICH, TUNI, VIA (Vigia)
