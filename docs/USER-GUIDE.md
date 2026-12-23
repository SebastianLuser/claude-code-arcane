# Not a Skill Issue — User Guide

## What is Not a Skill Issue?

Not a Skill Issue is a configuration harness for [Claude Code](https://docs.anthropic.com/en/docs/claude-code), [Codex CLI](https://github.com/openai/codex) and [Antigravity CLI](https://antigravity.google/). It provides a curated library of **454 skills**, **115 agents**, **13 hooks**, and **39 rules** that you selectively deploy into any project. Instead of shipping everything to every project (wasting tokens and degrading performance), you pick a **profile** that matches your stack and only the relevant tools get installed.

## Table of Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Support by Agent](#support-by-agent)
- [Codex CLI](#codex-cli)
- [Commands Reference](#commands-reference)
- [Profiles](#profiles)
  - [Profile Catalog](#profile-catalog)
  - [Core (always included)](#core-always-included)
- [Profile Composition](#profile-composition)
- [Workflows and Loops](#workflows-and-loops)
- [Adding and Removing Skills](#adding-and-removing-skills)
- [Worktree Support](#worktree-support)
- [Global Hooks](#global-hooks)
- [Recipes by Project Type](#recipes-by-project-type)
- [What Gets Installed](#what-gets-installed)
- [Manifest & Tracking](#manifest--tracking)
- [In-Session Skills](#in-session-skills)
- [Recommended MCPs](#recommended-mcps)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)

---

## Requirements

- **Node.js 20+** and **npm 7+**: `npx` needs npm 7 to resolve the package name to its `skill-issue` bin
- **Claude Code** ([installation guide](https://docs.anthropic.com/en/docs/claude-code)), **Codex CLI** ([repository](https://github.com/openai/codex)) or **Antigravity CLI** (`agy`)
- The target project directory must already exist

## Installation

No installation needed — Not a Skill Issue runs via `npx`:

```bash
npx not-a-skill-issue install backend-typescript+agile
```

That's it. `npx` downloads and runs the latest version automatically.

Bare `skill-issue` is the *bin* name (`arcane`, the name before the rename, still works) and only reaches your `PATH` after a global install. If you prefer the shorter form, install it first:

```bash
npm install -g not-a-skill-issue
skill-issue install backend-typescript+agile      # same as the npx line above
```

Do not install from a downloaded copy of this repo: `install` targets the current directory, so running it inside a `not-a-skill-issue-*` folder from the Releases page deploys the profile into that folder instead of your project.

## Quick Start

```bash
# 1. Navigate to your project
cd ~/projects/my-app

# 2. Install a profile
npx not-a-skill-issue install backend-typescript+agile

# 3. Open Claude Code
claude
```

Your project now has skills, agents, hooks, rules, and permissions tailored for your stack.

---

## Support by Agent

*Native* means the content is installed as written; *translated*, that the installer rewrites it for the agent; *omitted*, that it is not installed there.

| Part | Claude Code | Codex CLI | Antigravity CLI |
|---|---|---|---|
| Skills | Native | Translated, in `.agents/skills/` | Same files as Codex |
| Docs the skills name | Native | Translated, in `.agents/docs/` | Same files as Codex |
| Rules that are always on | Native | Translated: a block in `AGENTS.md` | Translated: one file each in `.agents/rules/` |
| Rules scoped with `paths:` | Native | Omitted | Translated: loaded by glob |
| Agents | Native | Translated: TOML roles, no model or tool limits | Translated: subagents, no tool limits |
| Guard before a command or edit | Native: asks or blocks | Translated: blocks where Claude Code asks | Translated: forces the question; without a terminal that is a no |
| Other hooks (session start, session watch, compaction) | Native | Omitted | Omitted |
| Permissions, status line, output styles | Native | Omitted | Omitted |

| Command | Claude Code | Codex CLI | Antigravity CLI |
|---|---|---|---|
| `install`, `update`, `remove`, `doctor`, `clean` | Yes | Yes | Yes |
| `add`, `status`, `worktree`, `global` | Yes | No | No |

---

## Codex CLI

![Where each part goes in Claude Code, Codex CLI and Antigravity CLI](https://raw.githubusercontent.com/SebastianLuser/not-a-skill-issue/main/.github/assets/codex-layout.svg)

Since 4.0.0 the same profiles install for [Codex CLI](https://github.com/openai/codex). Add `--agent codex` to `install`:

```bash
npx not-a-skill-issue install backend-typescript+agile --agent codex
```

- **Skills** go to `.agents/skills/`, where Codex reads them. Paths to `.claude/` and `CLAUDE.md` are rewritten. Where a skill relies on something only Claude Code has (asking with options, subagents, `$ARGUMENTS`, `` !`command` ``), it says what to do without it.
- **Rules** that are always on go into a marked block of `AGENTS.md` (`<!-- arcane:start -->` … `<!-- arcane:end -->`); your own text in that file stays. Rules scoped with `paths:` are left out: Codex has no equivalent.
- **Agents** become TOML roles in `.codex/agents/<division>/`, and **docs** go to `.agents/docs/`.
- **The guard** is wired into `.codex/hooks.json`, next to your own hooks. Codex runs project hooks only after you trust them in `/hooks`. A Codex hook cannot ask, so where Claude Code would ask you first, the guard blocks the call and tells the model to ask you. It runs from any subfolder of the project. When an update changes the hook, trust it again in `/hooks`: until then it does not run.
- **Not for Codex yet:** session hooks (session watch, compaction, session log), permissions, status line and output style.

`update`, `remove`, `doctor` and `clean` handle a Codex install, alone or next to a Claude Code one in the same project. `add`, `status` and `worktree` work on the Claude Code install only, for now.

To run Claude Code or Codex CLI on DeepSeek models, see [DeepSeek models](deepseek.md).

---

## Antigravity CLI

The same profiles install for Antigravity CLI (`agy`). Add `--agent antigravity` to `install`:

```bash
npx not-a-skill-issue install backend-typescript+agile --agent antigravity
```

Everything goes under `.agents/`:

- **Skills and docs** are the same files Codex gets, so both agents can share a project. A shared file leaves only when neither install names it. Where one of them names a `.codex/` path, read it as `.agents/`.
- **Rules** are one file each in `.agents/rules/`; rules scoped with `paths:` load by glob. With Codex installed in the same project, `agy` also reads Codex's `AGENTS.md`, so the always-on rules reach it twice.
- **Agents** are subagents in `.agents/agents/`. They keep no tool limits: a read-only agent can edit there.
- **The guard** is wired into `.agents/hooks.json`, next to your own hooks. Where Claude Code would ask you, it forces the question (`force_ask`); without a terminal that is a no.
- **Not for Antigravity yet:** session hooks, permissions, status line and output style.

`update`, `remove`, `doctor` and `clean` handle it. `add`, `status` and `worktree` work on the Claude Code install only.

`/changelog` is also a built-in command of `agy`.

---

## Commands Reference

### `npx not-a-skill-issue install` — Install profiles

```bash
# Interactive picker: detects your stack, pre-selects matching profiles,
# and lets you add more from a menu grouped by category
npx not-a-skill-issue install

# Install a specific profile
npx not-a-skill-issue install backend-typescript

# Combine profiles with +
npx not-a-skill-issue install backend-typescript+agile+testing

# Install to a specific directory (default: current dir)
npx not-a-skill-issue install unity-dev --target ~/projects/my-game

# Preview without installing
npx not-a-skill-issue install unity-dev --dry-run

# Force overwrite without backup
npx not-a-skill-issue install unity-dev --force

# Install for Codex CLI instead of Claude Code
npx not-a-skill-issue install backend-typescript --agent codex
```

The picker detects Unity, Unreal, Flutter, Go, NestJS, Next.js, React Native, React, .NET and native Android/iOS projects. Press Enter to accept the detected profiles as they are, or pick more from the menu; the `a+b+c` form skips the menu entirely.

If `.claude/` already exists, it is moved to `.claude.bak/` (or `.claude.bak-<time>/` when that one exists; no backup is ever deleted) and replaced. What Not a Skill Issue did not write moves back into the new `.claude/`: `settings.local.json`, session state, worktrees, the trash, and the skills, rules and agents you added yourself.

### `npx not-a-skill-issue add` — Add skills or profiles

```bash
# Add a single skill
npx not-a-skill-issue add api-design

# Add multiple skills
npx not-a-skill-issue add owasp-top10-check secret-management

# Add an entire profile
npx not-a-skill-issue add +security

# Add multiple profiles
npx not-a-skill-issue add +database +testing

# Interactive picker
npx not-a-skill-issue add
```

Without arguments, `add` opens the same picker as `install`, restricted to what is **not** installed yet: profiles grouped by category, or individual skills searchable by name. Outside a terminal (no TTY) it prints the addable catalog instead.

### `npx not-a-skill-issue remove` — Remove skills, profiles, or agents

```bash
# Remove a single skill
npx not-a-skill-issue remove api-design

# Remove multiple skills
npx not-a-skill-issue remove slack postman

# Remove entire profile (exclusive skills + agents + rules)
npx not-a-skill-issue remove +agile

# Mix: remove a profile and a skill
npx not-a-skill-issue remove +testing api-design

# Remove using a specific content source instead of the installed version
npx not-a-skill-issue remove +testing --source bundled
```

When removing a profile, Not a Skill Issue only removes assets **exclusive** to that profile, and moves them to `.claude/.skill-issue-trash/` instead of deleting them. Skills, agents, and rules shared with other active profiles are preserved. Core skills and the core profile cannot be removed.

What gets deleted is read from that profile's definition, so `remove` uses the content of the version recorded in your manifest. If that version is no longer cached it falls back to the current one and says so: a profile whose skill or agent list changed between the two can leave files behind, and `--source` is the escape hatch. The known limit is that two builds sharing a version number (a local checkout and the published release, say) are indistinguishable, so removing content installed from an unreleased source needs `--source bundled` explicitly.

### `npx not-a-skill-issue list` — List available profiles and skills

```bash
npx not-a-skill-issue list
```

Shows all profiles grouped by category, with descriptions, and marks which are currently installed.

### `npx not-a-skill-issue status` — Check current installation

```bash
npx not-a-skill-issue status
```

Shows installed profiles, skill count, rules, agents, installation date, and worktree info.

Inside a worktree it also says where the main checkout is and what is shared:

```
=== Not a Skill Issue Status ===
  Profiles:  backend-typescript + agile
  Worktree:  yes (main: /path/to/main/checkout)
  Shared:    hooks, docs (symlinked)
  ...
```

### `npx not-a-skill-issue doctor` — Check that the install works

```bash
npx not-a-skill-issue doctor
npx not-a-skill-issue doctor --target ../other-project
```

Read-only. Each check prints ✓, `!` (warning) or ✗ (failure) with a fix:

- **Hooks:** every script `settings.json` runs exists and parses with bash; hooks still wired with a relative path, which fails inside a worktree.
- **Settings:** `settings.json` is valid JSON.
- **Content:** every skill and rule in the manifest is on disk.
- **Python:** one starts, since the guard and the session watch need it.
- **Permissions and secrets:** allow rules that skip every confirmation (`Bash(*)`, `Bash(gh *)`, `bypassPermissions`), and credentials in `settings.json`, `settings.local.json` or `.mcp.json`.

It exits with code 1 when a check fails.

### `npx not-a-skill-issue update` — Check for updates

```bash
npx not-a-skill-issue update

# Only this repo, instead of every registered installation
npx not-a-skill-issue update --here

# Preview
npx not-a-skill-issue update --dry-run

# Quiet mode (for hooks — fails silently)
npx not-a-skill-issue update --quiet

# Go back to the version each installation was on before its last update
npx not-a-skill-issue update --to previous

# Go to a release or a commit
npx not-a-skill-issue update --to v3.6.0
```

**Going back with `--to`.** It runs the same update against the content of the version
you name, so `--here`, `--dry-run` and `--force` mean what they always mean. Files you edited
follow the rules of any update: one that both versions ship unchanged is left alone, and one
they ship differently is replaced, with your copy moved to `.claude/.skill-issue-trash/`. It never
updates the npm package, and `--source` does not apply to it. The
version is a release (`v3.6.0`), a commit that is in the history of `main`, or `previous`;
`skill-issue doctor` shows the version an installation came from. Without `--here`, `previous`
takes every registered installation to its own earlier version, including the ones the last
update did not change: prefer `--here`, or name the version. A version that is neither cached nor reachable on GitHub stops
the command without touching the installed content. The next `update` without `--to` returns to the
newest version.

**What it will and will not touch.** Not a Skill Issue only updates or removes content its own
manifest records having installed. A skill or agent you wrote by hand in `.claude/`
is reported as `Left alone (not installed by Not a Skill Issue)` and never modified — including
under `--force`, which only exists to overwrite *Not a Skill Issue's* files that you edited
locally. Files you edited that Not a Skill Issue does own are skipped as `customized`.

When a skill really does leave the profile, it is moved to `.claude/.skill-issue-trash/`
rather than deleted, so a wrong call is recoverable. The trash sits outside
`.claude/skills/`, so a removed skill stops loading immediately.

### `npx not-a-skill-issue clean` — Remove Not a Skill Issue from a project

```bash
npx not-a-skill-issue clean --force
```

Removes `.claude/` and every `.claude.bak*/` backup from the current directory. Requires `--force` flag.

### `npx not-a-skill-issue worktree` — Create worktrees with Not a Skill Issue

```bash
# Create worktree + install Not a Skill Issue in one step
npx not-a-skill-issue worktree feat/new-api --profile backend-typescript+agile

# Inherits profile from current installation
npx not-a-skill-issue worktree feat/new-api

# With dependency install and Docker port isolation
npx not-a-skill-issue worktree feat/new-api --install-deps --isolate

# Custom path and base branch
npx not-a-skill-issue worktree feat/new-api --path ../my-api-worktree --base develop

# Preview without creating
npx not-a-skill-issue worktree feat/new-api --dry-run

# Don't share hooks/docs from current installation
npx not-a-skill-issue worktree feat/new-api --no-share
```

### `npx not-a-skill-issue global` — Manage global hooks

```bash
# Install global SessionStart hook (worktree-isolation auto-apply)
npx not-a-skill-issue global

# Show global hooks status
npx not-a-skill-issue global --status

# Remove global hooks
npx not-a-skill-issue global --remove
```

---

## Profiles

### Profile Catalog

All profiles are equal — pick any combination that fits your work. They are grouped by category for discovery (same grouping the interactive picker and `list` use). The full per-profile table lives in the [README](../README.md#profiles); summary by category:

| Category | Profiles |
|----------|----------|
| **Backend** | `backend-typescript`, `backend-go`, `backend-dotnet`, `backend-nestjs`, `backend-nextjs` |
| **Frontend & Design** | `frontend-react-vite`, `design` |
| **Mobile** | `mobile-react-native`, `mobile-flutter`, `mobile-android-kotlin`, `mobile-ios-swift` |
| **Gamedev** | `unity-dev`, `unity-design`, `unreal-dev`, `visual-novel`, `audio`, `meshy`, `blender` |
| **Platform & Quality** | `infra`, `database`, `security`, `testing`, `ai` |
| **Project Management** | `agile`, `jira`, `clickup`, `integrations` |
| **Business** | `business`, `clevel`, `finance`, `marketing`, `ecommerce`, `regulatory` |
| **Personal** | `second-brain`, `job-hunt`, `freelance` |
| **Utilities** | `docs`, `self-improving`, `statusline` |
| **Workflows** | `code-flow`, `review-flow`, `improve-skill-flow`: other profiles bring them; see [Workflows and Loops](#workflows-and-loops) |

Older names still install and update: `backend-ts`, `frontend`, `mobile`, `flutter`, `ios-native` and `android-native` resolve to `backend-typescript`, `frontend-react-vite`, `mobile-react-native`, `mobile-flutter`, `mobile-ios-swift` and `mobile-android-kotlin`.

### Core (always included)

Every installation automatically loads `core.yaml` first:

| Category | Contents |
|----------|----------|
| **Skills (19)** | commit, create-pr, changelog, check, quality-review, context-prime, what-next, start, fix-issue, hotfix, brainstorm, scope-check, reverse-document, tech-debt, skill-issue-status, skill-issue-list, skill-issue-add, skill-issue-remove, skill-issue-clean |
| **Rules (4)** | verification, agent-delegation, user-language, shell-commands. The coding rules (implementation-workflow, test-standards, code-comments, prototype-code, data-files, git-worktrees) and `/kickoff` come with the `code-flow` workflow |
| **Hooks (7)** | session-start, check-update, guard, session-watch (post-tool), pre-compact, post-compact, session-stop. `code-flow` adds detect-gaps, validate-commit, worktree-stop and the format/type check on stop; `improve-skill-flow` adds validate-skill-change; `unreal-dev` adds detect-unreal |
| **Agents** | none: a profile like `job-hunt` has no use for QA agents, so they ship with `+testing`, and the security architect with `+security` |
| **Permissions** | 15 allow (git, ls, gh pr/issue/run and read-only gh, curl) + 13 deny (force push, reset --hard, clean -f, sudo, .env, etc.) |

---

## Profile Composition

Profiles are combined using the `+` separator. The system deduplicates skills automatically.

```bash
npx not-a-skill-issue install <profile>[+<profile>][+<profile>...]
```

Each profile is a YAML file that bundles skills, agents, rules, and permissions:

```yaml
# profiles/backend-typescript.yaml
name: backend-typescript
category: backend
skills: [api-design, auth-strategy, jwt-strategy, ...]
rules:
  universal: [backend-code, api-code, migration-code]
agents: [engineering]
permissions:
  allow: ["Bash(npm *)", "Bash(docker ps*)"]
```

### Rules

1. **Always explicit** — there is no "full" or "all" profile. You choose what you need.
2. **Core is automatic** — its 19 universal skills, 4 rules and 7 hooks are always included. Workflows come with the profiles that name them (`workflows: [code-flow]`).
3. **All profiles combine freely** — `unity-dev+unity-design`, `backend-go+frontend-react-vite`, or `backend-typescript+agile+testing`; there is no required "base".
4. **Deduplication is automatic** — overlapping skills across profiles are installed once.
5. **Replace, not merge** — installing a new profile replaces the previous one entirely (with backup).

---

## Workflows and Loops

A **workflow** is a process with a starting point and an end: implement a feature, apply to a job, improve a skill. A **loop** is a part of a workflow that repeats until a condition holds, with a limit. Workflows ship as profiles named `-flow`; a standalone loop would be named `-loop`.

| Workflow | Starts with | Steps | Loop inside |
|---|---|---|---|
| `code-flow` | `/kickoff`, or asking for an implementation | work mode → goal and criteria in `active.md` → implement → fresh reviewer | goal review: FAIL → fix → review again, at most 2 FAIL, then both verdicts go to you |
| `review-flow` | `/job-apply`, `/cv-tailor`, `/cover-letter` | draft → fresh-context reviewer → apply its edits → export | none: one review round on purpose |
| `improve-skill-flow` | `/skill-improve <skill>` | static test → targeted fix → retest | test → fix → retest: keeps a change only if the score rose, reverts it otherwise |

**Who runs the loop.** The main session. It does the work or delegates a bounded part, launches the reviewer with a clean context, reads the verdict, counts the rounds and stops at the limit. A subagent cannot start another one, so a loop never lives inside a subagent. The round count goes into `active.md` (`Review: round N — verdict`), so a compaction does not reset it.

**How you get one.** Code profiles bring `code-flow`, `job-hunt` brings `review-flow`, `self-improving` brings `improve-skill-flow`; `install` and `update` add `code-flow` to any project with code in it. Add one by hand with `npx not-a-skill-issue add +review-flow`. A workflow brings its rules, skills and hooks, and goes when the last profile that brought it goes.

**Writing one.** A profile with `category: workflow`, an `entry:` (shown by `list` and the picker), its `rules`, `skills` and `hooks`, and an optional `loops:` that describes each loop (`name`, `until`, `limit`) for people; the rule or skill is what runs it. Other profiles bring it with `workflows: [<name>]`.

---

## Adding and Removing Skills

After the initial install, you can incrementally add or remove skills and profiles without reinstalling.

### Add workflow

```bash
# Start with a profile
npx not-a-skill-issue install backend-typescript

# Later, add testing and security
npx not-a-skill-issue add +testing +security

# Add a specific skill you need
npx not-a-skill-issue add docker-setup

# Check what you have
npx not-a-skill-issue status
```

### Remove workflow

```bash
# Remove a profile you no longer need (only exclusive assets are deleted)
npx not-a-skill-issue remove +testing

# Remove a specific skill
npx not-a-skill-issue remove docker-setup

# Start over completely
npx not-a-skill-issue clean --force
npx not-a-skill-issue install backend-typescript+agile
```

---

## Worktree Support

Work on multiple features in parallel using git worktrees, each with its own Not a Skill Issue installation.

### Create a worktree with Not a Skill Issue

```bash
# Create worktree + install Not a Skill Issue in one step
npx not-a-skill-issue worktree feat/new-api --profile backend-typescript+agile

# Inherits profile from current installation
npx not-a-skill-issue worktree feat/new-api

# With dependency install and Docker port isolation
npx not-a-skill-issue worktree feat/new-api --install-deps --isolate
```

### Worktree-aware installation

When you run `npx not-a-skill-issue install` inside a git worktree, Not a Skill Issue automatically:
- Detects it's in a worktree
- Finds the main worktree's Not a Skill Issue installation
- **Shares** hooks/ and docs/ via symlink (read-only, identical across worktrees)
- **Copies** skills/, agents/, and rules/ independently (can diverge per worktree)

```bash
# Manual: share from a specific installation
npx not-a-skill-issue install backend-typescript --share-from /path/to/main/worktree

# Disable sharing
npx not-a-skill-issue worktree feat/api --no-share
```

### What gets shared vs independent

| Asset | Behavior | Why |
|-------|----------|-----|
| `hooks/` | Shared (symlink) | Same hooks for all worktrees |
| `docs/` | Shared (symlink) | Documentation doesn't change per branch |
| `skills/` | Independent (copy) | Different worktrees may add/remove skills |
| `agents/` | Independent (copy) | Agent definitions could vary |
| `rules/` | Independent (copy) | Rules may differ per profile |
| `settings.json` | Independent (generated) | Permissions/hooks config per profile |
| `skill-issue-manifest.json` | Independent | Tracks this worktree's installation |

---

## Global Hooks

Install worktree-isolation scripts that auto-apply on every new Claude Code session:

```bash
# Install global hooks
npx not-a-skill-issue global

# Check status
npx not-a-skill-issue global --status

# Remove
npx not-a-skill-issue global --remove
```

This copies scripts to `~/.claude/scripts/worktree-isolation/` and adds a `SessionStart` hook to `~/.claude/settings.json`.

---

## Recipes by Project Type

```bash
# Unity dev only
npx not-a-skill-issue install unity-dev

# Unity with team and management
npx not-a-skill-issue install unity-dev+unity-design+agile+clickup

# Go microservice with infra
npx not-a-skill-issue install backend-go+infra+agile+jira

# Full-stack monorepo
npx not-a-skill-issue install backend-typescript+frontend-react-vite+testing+database

# Mobile app with CI/CD
npx not-a-skill-issue install mobile-react-native+agile+clickup+testing

# Secure backend with docs
npx not-a-skill-issue install backend-typescript+security+docs+database

# AI/ML project with data pipelines
npx not-a-skill-issue install backend-go+ai+infra

# SaaS with full marketing stack
npx not-a-skill-issue install backend-typescript+marketing+business+finance

# Regulated medical device
npx not-a-skill-issue install backend-typescript+regulatory+security+testing

# Founder advisory setup
npx not-a-skill-issue install clevel+business+finance+marketing

# With status bar
npx not-a-skill-issue install backend-typescript+agile+statusline
```

---

## What Gets Installed

When you run `npx not-a-skill-issue install`, the following structure is created inside your project:

```
my-project/.claude/
├── settings.json          # Permissions + hooks + optional statusline
├── skill-issue-manifest.json   # Installation metadata (tracks what's installed)
├── statusline.sh          # Only if you used +statusline
├── hooks/                 # 13 lifecycle hooks
├── skills/                # Only your profile's skills
│   └── */SKILL.md         # Each skill = one directory
├── rules/                 # Stack-specific rules
├── agents/                # Agent dirs per profile
└── docs/                  # General documentation
```

### Which agents a profile installs

A profile's `agents:` list accepts two forms:

```yaml
agents:
  - game                        # the whole division: 32 agents
  - quality/security-architect  # only that agent
```

Stack profiles use the granular form: every agent they install has to find
the skills it preloads in the same profile (`agents-integrity.test.ts`
checks it), and a whole division dragged in agents from other stacks. The granular
form exists because **divisions are thematic, not functional**: `qa-lead`,
`ux-designer` and `performance-analyst` live in `game/` and are wanted by profiles
that have nothing to do with gamedev. Before, the only way to get one was
to install all 30 — exactly the weight profiles exist to avoid.

Rules:

- If a profile already brings the whole division, a granular entry from that same
  division is a no-op, not a second copy.
- On uninstall, a granular entry deletes only its file, and removes the
  division directory only if it ends up empty.
- If another active profile declares the full division, that one wins: the granular
  entry deletes nothing, because it would break the other profile.

### settings.json

Generated automatically with merged permissions from all selected profiles. Includes:
- **Permissions allow/deny** — auto-approved and blocked commands
- **Hooks** — lifecycle hooks for session, tool usage, compaction, agents
- **Status line** — optional branch/context/session info (with `+statusline`)

---

## Manifest & Tracking

Every installation creates `.claude/skill-issue-manifest.json`:

```json
{
  "arcane_version": "1.0.0",
  "cli": "npm",
  "profile_command": "backend-typescript+agile",
  "profiles": ["core", "backend-typescript", "agile"],
  "installed_at": "2026-05-25T15:30:00Z",
  "total_skills": 56,
  "total_rules": 6,
  "installed_skills": ["commit", "create-pr", "..."],
  "installed_rules": ["backend-code", "api-code", "..."],
  "installed_agents": ["engineering/backend-architect", "engineering/node-engineer"],
  "source": "/path/to/not-a-skill-issue/package"
}
```

This file is used by `add`, `remove`, `status`, and `clean` commands to track the installation state.

---

## In-Session Skills

Once installed, manage the installation from within a Claude Code session:

| Skill | Description |
|-------|-------------|
| `/skill-issue-status` | Show installed profiles, skills, rules, and agents |
| `/skill-issue-list` | List everything available in Not a Skill Issue (profiles + skills) |
| `/skill-issue-add <skill\|+profile>` | Add skills or profiles without reinstalling |
| `/skill-issue-remove <skill\|+profile>` | Remove skills, profiles and their agents/rules |
| `/skill-issue-clean` | Uninstall Not a Skill Issue from the project (asks confirmation) |

```
/skill-issue-add docker-setup              Add one skill
/skill-issue-add +security                 Add entire security profile
/skill-issue-remove +agile                 Remove agile profile + its exclusive skills/agents
/skill-issue-status                        See what's installed
```

---

## Recommended MCPs

Several profiles ship skills that drive an external tool over MCP. **Not a Skill Issue does not bundle any
MCP server** — install the ones your stack needs and Claude Code connects to them.

### Game engines

| Engine | MCP server | Where it comes from | Wire it up with |
|--------|------------|---------------------|-----------------|
| **Unreal Engine 5** | `ModelContextProtocol` + `AllToolsets` | **Ships with the engine** — nothing to add to the project, just enable the plugins in the `.uproject` | `/install-mcp unreal` |
| **Unity** | [CoplayDev — MCP for Unity](https://github.com/CoplayDev/unity-mcp) | UPM package added to `Packages/manifest.json` | `/install-mcp unity` |
| **Unity** (alternative) | [CoderGamester — mcp-unity](https://github.com/CoderGamester/mcp-unity) | UPM package, opt-in | `/install-mcp unity --secondary` |

Both engines need the editor **open and running** for the server to answer — registering the
client does not start the server.

For Unreal, Epic also publishes a companion plugin:
[unreal-engine-skills-for-claude-code-plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin).
It ships the in-editor skills that operate and extend the MCP (`unreal-mcp`, `create-toolset`,
`unreal-skill`), which Not a Skill Issue deliberately does **not** duplicate — see `ATTRIBUTION.md`.

### Other integrations

| MCP server | Used by | Profile |
|------------|---------|---------|
| ClickUp | `/clickup` | `+clickup` |
| Figma | `/figma`, `/figma-to-code`, `/figma-tokens` | `+design` |
| Atlassian (Confluence) | `/confluence-expert`, `/atlassian-templates` | `+agile` |

`/jira-tickets` is the exception: it talks to the Jira REST API v3 over `curl`, not MCP.

Building your own server? `/mcp-server-builder` scaffolds one.

### Recommended complements

Not a Skill Issue leaves out what these already do well. Install them once, at user level, next to any profile:

| Complement | What it adds | Install |
|------------|--------------|---------|
| [Cloudflare `security-audit`](https://github.com/cloudflare/security-audit-skill) | Security audit for any codebase. Not a Skill Issue's `/game-security-audit` only covers games (saves, cheats, netcode) | `npx skills add https://github.com/cloudflare/security-audit-skill --skill security-audit --global` |
| [ponytail](https://github.com/DietrichGebert/ponytail) | Plugin that makes Claude write the least code that fully solves the task | `/plugin marketplace add DietrichGebert/ponytail`, then `/plugin install ponytail@ponytail` |

Not a Skill Issue used to ship its own `security-audit`, so a project installed before the rename would end up with two skills under that name. Run `npx not-a-skill-issue update` there first: it moves the old one to `.claude/.skill-issue-trash/`.

---

## Troubleshooting

### "Profile not found" error

Check available profiles with `npx not-a-skill-issue list`. Profile names are exact: `unity-dev`, not `unity`.

### Skills show as "WARN: not found"

The skill is referenced in the profile but doesn't exist in the skills directory. The installation continues — only that skill is skipped.

### Hooks not running

Make sure you opened Claude Code **inside the target project directory**:

```bash
cd ~/projects/my-game
claude
```

Hooks are relative to `.claude/` in the working directory.

### Restoring from backup

If something went wrong, your previous configuration is in `.claude.bak/` (the newest is the dated `.claude.bak-<time>/`, if there is one):

```bash
rm -rf ~/projects/my-game/.claude
mv ~/projects/my-game/.claude.bak ~/projects/my-game/.claude
```

---

## FAQ

### Can I combine multiple stack profiles?

Yes. `backend-go+frontend-react-vite` gives you both Go backend and React frontend skills. Duplicate skills are automatically deduplicated.

### Does the profile persist between Claude Code sessions?

Yes. The `.claude/` directory is part of your project. It persists until you run `clean` or install a different profile.

### Can I add a single skill without changing profiles?

Yes. Use `npx not-a-skill-issue add <skill-name>` to add individual skills. Use `npx not-a-skill-issue remove <skill-name>` to remove them. Changes are tracked in the manifest.

### How do I update Not a Skill Issue?

```bash
npx not-a-skill-issue update
```

Since Not a Skill Issue runs via `npx`, you always get the latest version. Use `npx not-a-skill-issue update` to check if a newer version is available.

### What's the difference between `+clickup` and `+jira`?

- **`+clickup`** uses MCP (Model Context Protocol) tools — requires a ClickUp MCP server configured in Claude Code
- **`+jira`** uses `curl` and the Jira REST API directly — no MCP needed, just API credentials

### Do I need `+agile` to use `+clickup` or `+jira`?

Not strictly, but `+agile` gives you sprint planning, standup reports, story management, and other project management skills that complement the tracker integration.

### Can I commit `.claude/` to my project's git repo?

Yes, and it's recommended. This way everyone on the team gets the same Claude Code configuration.

### How many tokens does a profile consume?

Each skill adds ~30-100 tokens to the system prompt. A typical stack profile (20-30 skills) adds ~1-2k tokens. The core profile adds ~500 tokens. Compare that to loading all 454 skills, which is why selective deploy matters.

### Why replace instead of merge on install?

Every skill loaded by Claude Code consumes system prompt tokens. More skills = more tokens per request = slower and less focused responses. `install` replaces to ensure optimal performance. Use `add`/`remove` for incremental changes.
