# Claude Code Arcane — User Guide

## What is Arcane?

Arcane is a configuration harness for [Claude Code](https://docs.anthropic.com/en/docs/claude-code). It provides a curated library of **454 skills**, **115 agents**, **13 hooks**, and **39 rules** that you selectively deploy into any project. Instead of shipping everything to every project (wasting tokens and degrading performance), you pick a **profile** that matches your stack and only the relevant tools get installed.

## Table of Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Commands Reference](#commands-reference)
- [Profiles](#profiles)
  - [Profile Catalog](#profile-catalog)
  - [Core (always included)](#core-always-included)
- [Profile Composition](#profile-composition)
- [Adding and Removing Skills](#adding-and-removing-skills)
- [Worktree Support](#worktree-support)
- [Global Hooks](#global-hooks)
- [Recipes by Project Type](#recipes-by-project-type)
- [What Gets Installed](#what-gets-installed)
- [Manifest & Tracking](#manifest--tracking)
- [In-Session Skills](#in-session-skills)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)

---

## Requirements

- **Node.js 20+**
- **Claude Code** CLI installed ([installation guide](https://docs.anthropic.com/en/docs/claude-code))
- The target project directory must already exist

## Installation

No installation needed — Arcane runs via `npx`:

```bash
npx claude-code-arcane install backend-typescript+agile
```

That's it. `npx` downloads and runs the latest version automatically.

## Quick Start

```bash
# 1. Navigate to your project
cd ~/projects/my-app

# 2. Install a profile
npx claude-code-arcane install backend-typescript+agile

# 3. Open Claude Code
claude
```

Your project now has skills, agents, hooks, rules, and permissions tailored for your stack.

---

## Commands Reference

### `npx claude-code-arcane install` — Install profiles

```bash
# Interactive picker: detects your stack, pre-selects matching profiles,
# and lets you add more from a menu grouped by category
npx claude-code-arcane install

# Install a specific profile
npx claude-code-arcane install backend-typescript

# Combine profiles with +
npx claude-code-arcane install backend-typescript+agile+testing

# Install to a specific directory (default: current dir)
npx claude-code-arcane install unity-dev --target ~/projects/my-game

# Preview without installing
npx claude-code-arcane install unity-dev --dry-run

# Force overwrite without backup
npx claude-code-arcane install unity-dev --force
```

If `.claude/` already exists, it is moved to `.claude.bak/` (or `.claude.bak-<time>/` when that one exists; no backup is ever deleted) and replaced. What Arcane did not write moves back into the new `.claude/`: `settings.local.json`, session state, worktrees, the trash, and the skills, rules and agents you added yourself.

### `npx claude-code-arcane add` — Add skills or profiles

```bash
# Add a single skill
npx claude-code-arcane add api-design

# Add multiple skills
npx claude-code-arcane add owasp-top10-check secret-management

# Add an entire profile
npx claude-code-arcane add +security

# Add multiple profiles
npx claude-code-arcane add +database +testing
```

### `npx claude-code-arcane remove` — Remove skills, profiles, or agents

```bash
# Remove a single skill
npx claude-code-arcane remove api-design

# Remove multiple skills
npx claude-code-arcane remove slack postman

# Remove entire profile (exclusive skills + agents + rules)
npx claude-code-arcane remove +agile

# Mix: remove a profile and a skill
npx claude-code-arcane remove +testing api-design

# Remove using a specific content source instead of the installed version
npx claude-code-arcane remove +testing --source bundled
```

When removing a profile, Arcane only removes assets **exclusive** to that profile, and moves them to `.claude/.arcane-trash/` instead of deleting them. Skills, agents, and rules shared with other active profiles are preserved. Core skills and the core profile cannot be removed.

What gets deleted is read from that profile's definition, so `remove` uses the content of the version recorded in your manifest. If that version is no longer cached it falls back to the current one and says so: a profile whose skill or agent list changed between the two can leave files behind, and `--source` is the escape hatch. The known limit is that two builds sharing a version number (a local checkout and the published release, say) are indistinguishable, so removing content installed from an unreleased source needs `--source bundled` explicitly.

### `npx claude-code-arcane list` — List available profiles and skills

```bash
npx claude-code-arcane list
```

Shows all profiles grouped by category, with descriptions, and marks which are currently installed.

### `npx claude-code-arcane status` — Check current installation

```bash
npx claude-code-arcane status
```

Shows installed profiles, skill count, rules, agents, installation date, and worktree info.

### `npx claude-code-arcane doctor` — Check that the install works

```bash
npx claude-code-arcane doctor
npx claude-code-arcane doctor --target ../other-project
```

Read-only. Each check prints ✓, `!` (warning) or ✗ (failure) with a fix:

- **Hooks:** every script `settings.json` runs exists and parses with bash; hooks still wired with a relative path, which fails inside a worktree.
- **Settings:** `settings.json` is valid JSON.
- **Content:** every skill and rule in the manifest is on disk.
- **Python:** one starts, since the guard and the session watch need it.
- **Permissions and secrets:** allow rules that skip every confirmation (`Bash(*)`, `Bash(gh *)`, `bypassPermissions`), and credentials in `settings.json`, `settings.local.json` or `.mcp.json`.

It exits with code 1 when a check fails.

### `npx claude-code-arcane update` — Check for updates

```bash
npx claude-code-arcane update

# Only this repo, instead of every registered installation
npx claude-code-arcane update --here

# Preview
npx claude-code-arcane update --dry-run

# Quiet mode (for hooks — fails silently)
npx claude-code-arcane update --quiet

# Go back to the version each installation was on before its last update
npx claude-code-arcane update --to previous

# Go to a release or a commit
npx claude-code-arcane update --to v3.6.0
```

**Going back with `--to`.** It runs the same update against the content of the version
you name, so `--here`, `--dry-run` and `--force` mean what they always mean. Files you edited
follow the rules of any update: one that both versions ship unchanged is left alone, and one
they ship differently is replaced, with your copy moved to `.claude/.arcane-trash/`. It never
updates the npm package, and `--source` does not apply to it. The
version is a release (`v3.6.0`), a commit that is in the history of `main`, or `previous`;
`arcane doctor` shows the version an installation came from. Without `--here`, `previous`
takes every registered installation to its own earlier version, including the ones the last
update did not change: prefer `--here`, or name the version. A version that is neither cached nor reachable on GitHub stops
the command without touching the installed content. The next `update` without `--to` returns to the
newest version.

**What it will and will not touch.** Arcane only updates or removes content its own
manifest records having installed. A skill or agent you wrote by hand in `.claude/`
is reported as `Left alone (not installed by Arcane)` and never modified — including
under `--force`, which only exists to overwrite *Arcane's* files that you edited
locally. Files you edited that Arcane does own are skipped as `customized`.

When a skill really does leave the profile, it is moved to `.claude/.arcane-trash/`
rather than deleted, so a wrong call is recoverable. The trash sits outside
`.claude/skills/`, so a removed skill stops loading immediately.

### `npx claude-code-arcane clean` — Remove Arcane from a project

```bash
npx claude-code-arcane clean --force
```

Removes `.claude/` and every `.claude.bak*/` backup from the current directory. Requires `--force` flag.

### `npx claude-code-arcane worktree` — Create worktrees with Arcane

```bash
# Create worktree + install Arcane in one step
npx claude-code-arcane worktree feat/new-api --profile backend-typescript+agile

# Inherits profile from current installation
npx claude-code-arcane worktree feat/new-api

# With dependency install and Docker port isolation
npx claude-code-arcane worktree feat/new-api --install-deps --isolate

# Custom path and base branch
npx claude-code-arcane worktree feat/new-api --path ../my-api-worktree --base develop

# Preview without creating
npx claude-code-arcane worktree feat/new-api --dry-run

# Don't share hooks/docs from current installation
npx claude-code-arcane worktree feat/new-api --no-share
```

### `npx claude-code-arcane global` — Manage global hooks

```bash
# Install global SessionStart hook (worktree-isolation auto-apply)
npx claude-code-arcane global

# Show global hooks status
npx claude-code-arcane global --status

# Remove global hooks
npx claude-code-arcane global --remove
```

---

## Profiles

### Profile Catalog

All profiles are equal — pick any combination that fits your work. They are grouped by category for discovery (same grouping the interactive picker and `list` use). The full per-profile detail lives in the [README](../README.md#available-profiles); summary by category:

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
| **Workflows** | `code-flow`, `review-flow`, `improve-skill-flow`: other profiles bring them; see [Workflows and loops](../README.md#5-workflows-and-loops) |

Older names still install and update: `backend-ts`, `frontend`, `mobile`, `flutter`, `ios-native` and `android-native` resolve to `backend-typescript`, `frontend-react-vite`, `mobile-react-native`, `mobile-flutter`, `mobile-ios-swift` and `mobile-android-kotlin`.

### Core (always included)

Every installation automatically loads `core.yaml` first:

| Category | Contents |
|----------|----------|
| **Skills (19)** | commit, create-pr, changelog, check, quality-review, context-prime, what-next, start, fix-issue, hotfix, brainstorm, scope-check, reverse-document, tech-debt, arcane-status, arcane-list, arcane-add, arcane-remove, arcane-clean |
| **Rules (4)** | verification, agent-delegation, user-language, shell-commands. The coding rules (implementation-workflow, test-standards, code-comments, prototype-code, data-files, git-worktrees) and `/kickoff` come with the `code-flow` workflow |
| **Hooks (7)** | session-start, check-update, guard, session-watch (post-tool), pre-compact, post-compact, session-stop. `code-flow` adds detect-gaps, validate-commit, worktree-stop and the format/type check on stop; `improve-skill-flow` adds validate-skill-change; `unreal-dev` adds detect-unreal |
| **Agents** | none: a profile like `job-hunt` has no use for QA agents, so they ship with `+testing` |
| **Permissions** | 15 allow (git, ls, gh pr/issue/run and read-only gh, curl) + 13 deny (force push, reset --hard, clean -f, sudo, .env, etc.) |

---

## Profile Composition

Profiles are combined using the `+` separator. The system deduplicates skills automatically.

```bash
npx claude-code-arcane install <profile>[+<profile>][+<profile>...]
```

### Rules

1. **Always explicit** — there is no "full" or "all" profile. You choose what you need.
2. **Core is automatic** — its 19 universal skills, 4 rules and 7 hooks are always included. Workflows come with the profiles that name them (`workflows: [code-flow]`).
3. **All profiles combine freely** — `unity-dev+unity-design`, `backend-go+frontend-react-vite`, or `backend-typescript+agile+testing`; there is no required "base".
4. **Deduplication is automatic** — overlapping skills across profiles are installed once.
5. **Replace, not merge** — installing a new profile replaces the previous one entirely (with backup).

---

## Adding and Removing Skills

After the initial install, you can incrementally add or remove skills and profiles without reinstalling.

### Add workflow

```bash
# Start with a profile
npx claude-code-arcane install backend-typescript

# Later, add testing and security
npx claude-code-arcane add +testing +security

# Add a specific skill you need
npx claude-code-arcane add docker-setup

# Check what you have
npx claude-code-arcane status
```

### Remove workflow

```bash
# Remove a profile you no longer need (only exclusive assets are deleted)
npx claude-code-arcane remove +testing

# Remove a specific skill
npx claude-code-arcane remove docker-setup

# Start over completely
npx claude-code-arcane clean --force
npx claude-code-arcane install backend-typescript+agile
```

---

## Worktree Support

Work on multiple features in parallel using git worktrees, each with its own Arcane installation.

### Create a worktree with Arcane

```bash
# Create worktree + install Arcane in one step
npx claude-code-arcane worktree feat/new-api --profile backend-typescript+agile

# Inherits profile from current installation
npx claude-code-arcane worktree feat/new-api

# With dependency install and Docker port isolation
npx claude-code-arcane worktree feat/new-api --install-deps --isolate
```

### Worktree-aware installation

When you run `npx claude-code-arcane install` inside a git worktree, Arcane automatically:
- Detects it's in a worktree
- Finds the main worktree's Arcane installation
- **Shares** hooks/ and docs/ via symlink (read-only, identical across worktrees)
- **Copies** skills/, agents/, and rules/ independently (can diverge per worktree)

### What gets shared vs independent

| Asset | Behavior | Why |
|-------|----------|-----|
| `hooks/` | Shared (symlink) | Same hooks for all worktrees |
| `docs/` | Shared (symlink) | Documentation doesn't change per branch |
| `skills/` | Independent (copy) | Different worktrees may add/remove skills |
| `agents/` | Independent (copy) | Agent definitions could vary |
| `rules/` | Independent (copy) | Rules may differ per profile |
| `settings.json` | Independent (generated) | Permissions/hooks config per profile |
| `arcane-manifest.json` | Independent | Tracks this worktree's installation |

---

## Global Hooks

Install worktree-isolation scripts that auto-apply on every new Claude Code session:

```bash
# Install global hooks
npx claude-code-arcane global

# Check status
npx claude-code-arcane global --status

# Remove
npx claude-code-arcane global --remove
```

This copies scripts to `~/.claude/scripts/worktree-isolation/` and adds a `SessionStart` hook to `~/.claude/settings.json`.

---

## Recipes by Project Type

```bash
# Unity dev only
npx claude-code-arcane install unity-dev

# Unity with team and management
npx claude-code-arcane install unity-dev+unity-design+agile+clickup

# Go microservice with infra
npx claude-code-arcane install backend-go+infra+agile+jira

# Full-stack monorepo
npx claude-code-arcane install backend-typescript+frontend-react-vite+testing+database

# Mobile app with CI/CD
npx claude-code-arcane install mobile-react-native+agile+clickup+testing

# Secure backend with docs
npx claude-code-arcane install backend-typescript+security+docs+database

# AI/ML project with data pipelines
npx claude-code-arcane install backend-go+ai+infra

# SaaS with full marketing stack
npx claude-code-arcane install backend-typescript+marketing+business+finance

# Regulated medical device
npx claude-code-arcane install backend-typescript+regulatory+security+testing

# With status bar
npx claude-code-arcane install backend-typescript+agile+statusline
```

---

## What Gets Installed

When you run `npx claude-code-arcane install`, the following structure is created inside your project:

```
my-project/.claude/
├── settings.json          # Permissions + hooks + optional statusline
├── arcane-manifest.json   # Installation metadata (tracks what's installed)
├── statusline.sh          # Only if you used +statusline
├── hooks/                 # 15 lifecycle hooks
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

Every installation creates `.claude/arcane-manifest.json`:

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
  "source": "/path/to/arcane/package"
}
```

This file is used by `add`, `remove`, `status`, and `clean` commands to track the installation state.

---

## In-Session Skills

Once installed, manage the installation from within a Claude Code session:

| Skill | Description |
|-------|-------------|
| `/arcane-status` | Show installed profiles, skills, rules, and agents |
| `/arcane-list` | List everything available in Arcane (profiles + skills) |
| `/arcane-add <skill\|+profile>` | Add skills or profiles without reinstalling |
| `/arcane-remove <skill\|+profile>` | Remove skills, profiles and their agents/rules |
| `/arcane-clean` | Uninstall Arcane from the project (asks confirmation) |

```
/arcane-add docker-setup              Add one skill
/arcane-add +security                 Add entire security profile
/arcane-remove +agile                 Remove agile profile + its exclusive skills/agents
/arcane-status                        See what's installed
```

---

## Troubleshooting

### "Profile not found" error

Check available profiles with `npx claude-code-arcane list`. Profile names are exact: `unity-dev`, not `unity`.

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

Yes. Use `npx claude-code-arcane add <skill-name>` to add individual skills. Use `npx claude-code-arcane remove <skill-name>` to remove them. Changes are tracked in the manifest.

### How do I update Arcane?

```bash
npx claude-code-arcane update
```

Since Arcane runs via `npx`, you always get the latest version. Use `npx claude-code-arcane update` to check if a newer version is available.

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
