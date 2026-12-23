# Not a Skill Issue

![Not a Skill Issue: 454 skills, 115 agents, 13 hooks and 39 rules for Claude Code, Codex CLI and Antigravity CLI](https://raw.githubusercontent.com/SebastianLuser/not-a-skill-issue/main/.github/assets/banner.svg)

[![npm](https://img.shields.io/npm/v/not-a-skill-issue)](https://www.npmjs.com/package/not-a-skill-issue) [![license](https://img.shields.io/npm/l/not-a-skill-issue)](LICENSE)

> **454 skills, 115 agents, 13 hooks and 39 rules for Claude Code, Codex CLI and Antigravity CLI — selective deploy by profile.**

Pick a **profile** that matches your stack, and only its skills, agents, rules and hooks go into your project. Fewer tokens, nothing you did not ask for, and one command to add, remove or update it later.

## Quick start

Run it inside your own project. Needs Node 20+ and npm 7+; nothing to clone.

```bash
npx not-a-skill-issue install backend-typescript+agile                 # Claude Code
npx not-a-skill-issue install backend-typescript+agile --agent codex   # Codex CLI
npx not-a-skill-issue install backend-typescript+agile --agent antigravity   # Antigravity CLI
```

Not sure what to pick? `npx not-a-skill-issue install` with no arguments detects your stack and opens a picker.

> **Do not install from a downloaded copy of this repo.** `install` targets the current directory, so running it inside a `not-a-skill-issue-*` folder deploys the profile into that folder instead of your project.

## How it works

![How it works: pick profiles, merge them with core and deduplicate, install for Claude Code, Codex CLI or Antigravity CLI](https://raw.githubusercontent.com/SebastianLuser/not-a-skill-issue/main/.github/assets/how-it-works.svg)

- **Profiles** are YAML files that list skills, rules, agents, hooks and permissions. Combine any of them with `+`; there is no base profile.
- **Core** is always loaded first: 19 skills (commit, create-pr, quality-review, what-next…), 7 hooks, 4 rules and security permissions.
- **Workflows** such as `code-flow` (work mode, goal, fresh-context review) come with the profiles that need them.
- **A manifest** records every file Not a Skill Issue wrote, so `update` keeps your edits and `remove` takes out only what Not a Skill Issue added. `clean` deletes the whole `.claude/` and its backups.

The whole harness (layers, hooks by event, who makes and who checks) is mapped in [docs/harness.md](docs/harness.md).

## Supported agents

![Where each part goes in Claude Code, Codex CLI and Antigravity CLI](https://raw.githubusercontent.com/SebastianLuser/not-a-skill-issue/main/.github/assets/codex-layout.svg)

| Agent | Install |
|---|---|
| **Claude Code** | `install <profile>` |
| **Codex CLI** | `install <profile> --agent codex` |
| **Antigravity CLI** | `install <profile> --agent antigravity` |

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

Details per agent (what is rewritten, how the guard answers, what is not there yet) are in the User Guide: [Codex CLI](docs/USER-GUIDE.md#codex-cli), [Antigravity CLI](docs/USER-GUIDE.md#antigravity-cli).

To run Claude Code or Codex CLI on DeepSeek models, see [DeepSeek models](docs/deepseek.md): it is a provider setting, the install does not change.

## What's inside

| Component | Count | What it is |
|---|---:|---|
| Skills | 454 | Slash commands and guides the agent loads when relevant |
| Agents | 115 | Specialist subagents in 17 divisions (engineering, game, product…) |
| Rules | 39 | Always-on or path-scoped instructions |
| Hooks | 13 | Guard, session watch, compaction log, commit checks |
| Profiles | 43 | Bundles of the above, one per stack or kind of work |

Browse them in the [skills catalog](docs/SKILLS-CATALOG.md) and the [agent hierarchy](docs/agent-hierarchy.md).

## Profiles

Combine freely: `backend-go+infra+agile`, `unity-dev+unity-design+clickup`, `backend-typescript+security+testing`. Categories: backend, frontend and design, mobile, gamedev, platform and quality, project management, business, personal, utilities and workflows.

<details>
<summary><b>All 43 profiles</b> with their stack and skill count</summary>

Older names still install and update: `backend-ts`, `frontend`, `mobile`, `flutter`, `ios-native` and `android-native` resolve to `backend-typescript`, `frontend-react-vite`, `mobile-react-native`, `mobile-flutter`, `mobile-ios-swift` and `mobile-android-kotlin`.

### Backend

| Profile | Stack | Skills | Agents |
|---------|-------|--------|--------|
| `backend-typescript` | Backend TypeScript — Fastify, Prisma, Zod, API design | 29 | engineering |
| `backend-go` | Backend Go — Clean Arch, DB, auth, API, CI | 29 | engineering, quality |
| `backend-dotnet` | Backend .NET — ASP.NET Core, Vertical Slice/Clean, EF Core, JWT | 28 | engineering |
| `backend-nestjs` | Backend NestJS — feature modules, DI, Prisma, JWT, microservices | 28 | engineering |
| `backend-nextjs` | Next.js full-stack — App Router, RSC, Server Actions, SEO, AI SDK | 29 | engineering |

### Frontend & Design

| Profile | Stack | Skills | Agents |
|---------|-------|--------|--------|
| `frontend-react-vite` | React + Vite + TypeScript | 24 | engineering |
| `design` | Figma, UX review, design system, handoff | 6 | product |

### Mobile

| Profile | Stack | Skills | Agents |
|---------|-------|--------|--------|
| `mobile-react-native` | React Native + Expo + TypeScript | 19 | engineering |
| `mobile-flutter` | Flutter + Dart cross-platform | 16 | engineering |
| `mobile-android-kotlin` | Kotlin + Jetpack Compose + Material Design 3 | 15 | engineering |
| `mobile-ios-swift` | Swift + UIKit/SwiftUI + Apple HIG | 15 | engineering |

### Gamedev

| Profile | Stack | Skills | Agents |
|---------|-------|--------|--------|
| `unity-dev` | Unity programmer — C#, architecture, performance, builds | 25 | game, quality |
| `unity-design` | Game designer — GDDs, balance, art bible, playtesting | 23 | game, product |
| `meshy` | 3D asset production with Meshy AI — credit-gated generation, single master + cheap derivatives, printability | 6 | — |
| `blender` | Blender for game assets — tri budget and topology, materials with bake and color space, baked animation, validated export | 7 | — |
| `unreal-dev` | Unreal Engine 5 programmer — C++, Blueprints, GAS, replication, rendering, packaging | 54 | game, quality |
| `visual-novel` | Visual novel developer — Ren'Py, narrative, branching | 21 | visualnovel, game |
| `audio` | Game audio — direction, composition, sound design, middleware, VO, QA | 13 | audio, game |

### Platform & Quality

| Profile | Adds | Skills | Agents |
|---------|------|--------|--------|
| `infra` | Terraform, observability, secrets, rollback, K8s | 32 | devops |
| `database` | Indexing, migrations, seeding, replicas, optimization | 11 | engineering |
| `security` | Audits, OWASP, secrets, backups | 12 | quality |
| `testing` | Contract, performance, regression, flakiness | 12 | quality |
| `ai` | LLM cost optimization, RAG, ML, data engineering, agent and MCP design | 12 | ai |

### Project Management

| Profile | Adds | Skills | Agents |
|---------|------|--------|--------|
| `agile` | Sprints, standups, retros, estimates | 41 | management, product, engineering |
| `jira` | Jira via REST API — issues, sprints, boards | 1 | — |
| `clickup` | ClickUp via MCP — tasks, docs, time tracking | 1 | — |
| `integrations` | GitHub Projects, Slack, Postman, Stripe, email templates, Microsoft 365, Snowflake, stack evaluation | 8 | integrations |

### Business

| Profile | Adds | Skills | Agents |
|---------|------|--------|--------|
| `business` | Contracts, customer success, revenue ops, sales | 4 | business |
| `clevel` | C-suite advisors, board prep, strategic ops | 28 | clevel, engineering |
| `finance` | Investment analysis, financial modeling, SaaS metrics | 3 | business |
| `marketing` | Content, growth, SEO/CRO, strategy, analytics | 44 | marketing |
| `ecommerce` | Language-agnostic end-to-end commerce — data model, checkout, inventory, orders, payments, promotions, shipping/tax, listings, analytics, feeds, storefront, subscriptions | 21 | ecommerce |
| `regulatory` | ISO 13485, GDPR, FDA, SOC 2, ISMS, QMS, MDR | 13 | regulatory |

### Personal

| Profile | Adds | Skills | Agents |
|---------|------|--------|--------|
| `second-brain` | Second brain in Obsidian — frictionless capture, daily/weekly/monthly reviews, atomic notes and hub files (PARA + Zettelkasten), ranked search, context cache across sessions, vault health audit, native syntax (markdown, Bases, Canvas) | 14 | — |
| `job-hunt` | Job search end-to-end — master profile, ATS CV with verification, job scraping with dedup, LinkedIn, portfolio, cover letters, outreach, interview prep, LinkedIn posts/carousels/comments/replies/inbox with an en/es humanizer, registry/CSV traceability, fresh-context review agents | 23 | career |
| `freelance` | Freelance projects — keyless public-source scanning with dedup, market rate intel, client risk screening, proposals priced above your net floor rate, contracts/SOWs, registry/CSV traceability, kickoff scope validation, delivery and change orders, acquisition-cost pipeline, Fiverr gigs | 17 | freelance |

### Utilities

| Profile | Adds | Skills | Agents |
|---------|------|--------|--------|
| `docs` | PDF, PPTX, XLSX, DOCX, architecture decisions | 6 | — |
| `self-improving` | Agent self-improvement and skill extraction | 2 | — |
| `statusline` | Claude Code status bar (branch, division, session info) | 0 | — |

### Workflows

A workflow is a process with a starting point. Other profiles bring it with `workflows: [...]`, or add it on its own with `skill-issue add +<name>`.

| Profile | Adds | Skills | Agents |
|---------|------|--------|--------|
| `code-flow` | Work mode question, progress file, goal review by a fresh subagent (loop: up to 2 FAIL rounds), test and comment standards, worktree hygiene. Start: `/kickoff`. Brought by every code profile | 1 | — |
| `review-flow` | A fresh-context reviewer checks every tailored CV or cover letter before export. Start: `/job-apply`. Brought by `job-hunt` | 0 | — |
| `improve-skill-flow` | Test a skill, fix it, test again; keep the change only if the score rose. Start: `/skill-improve`. Brought by `self-improving` | 2 | — |

### Core (always included)

| Profile | Brings | Skills | Agents |
|---------|--------|--------|--------|
| `core` | commit, create-pr, quality-review, what-next, the skill-issue-* skills and more; 7 hooks, 4 rules, security permissions | 19 | — |

</details>

## Commands

| Command | What it does |
|---|---|
| `install <a+b>` | Install profiles (`--dry-run` to preview, `--agent codex` or `antigravity`) |
| `add <skill \| +profile>` | Add skills or profiles; no arguments opens the picker |
| `remove <skill \| +profile>` | Remove them; anything another profile still uses stays |
| `update` | Bring every install up to the latest content (`--here` for this project only) |
| `status` / `list` | What is installed / what is available |
| `doctor` | Check that hooks, settings and content work |
| `clean --force` | Remove Not a Skill Issue from the project |
| `worktree <branch>` | Create a git worktree with Not a Skill Issue already installed |

Prefix each with `npx not-a-skill-issue`. Inside Claude Code, `/skill-issue-status`, `/skill-issue-add`, `/skill-issue-remove`, `/skill-issue-list` and `/skill-issue-clean` do the same. Every option is in the [commands reference](docs/USER-GUIDE.md#commands-reference).

## Documentation

| Guide | Covers |
|---|---|
| [User Guide](docs/USER-GUIDE.md) | Commands, profiles, workflows and loops, Codex, worktrees, recipes, recommended MCPs, troubleshooting |
| [DeepSeek models](docs/deepseek.md) | Running Claude Code or Codex CLI on DeepSeek's API |
| [Skills catalog](docs/SKILLS-CATALOG.md) | Every skill by category |
| [Agent hierarchy](docs/agent-hierarchy.md) | Agents by division and who delegates to whom |
| [Harness](docs/harness.md) | How the layers, hooks and reviews fit together |
| [Directory structure](docs/directory-structure.md) | What lives where in this repo |
| [CLAUDE.md](CLAUDE.md) | Contributing: architecture, invariants, how to add content |

<details>
<summary><b>Repository layout</b></summary>

```
not-a-skill-issue/
├── package.json               # npm package (bin: skill-issue)
├── src/                       # TypeScript CLI
│   ├── cli.ts                 # Entry point (Commander.js)
│   ├── commands/              # install, add, remove, list, status, update, doctor, clean, worktree, global, portability
│   ├── targets/               # Coding agents: Claude Code, Codex CLI and Antigravity CLI layouts
│   ├── profiles.ts            # YAML profile parser + merge
│   ├── installer.ts           # Copy logic (skills, hooks, rules, agents, docs)
│   ├── worktree.ts            # Git worktree detection, creation, sharing
│   ├── manifest.ts            # Read/write skill-issue-manifest.json
│   ├── types.ts               # TypeScript interfaces
│   └── utils.ts               # Cross-platform helpers
├── skills/                    # 454 skills (flat, one dir per skill)
├── profiles/                  # 43 profiles (YAML)
├── agents/                    # 17 dirs, 115 agents (Markdown)
├── hooks/                     # 13 lifecycle hooks (Bash, and Node where Bash falls short)
├── rules/                     # 39 rules (Markdown)
├── templates/                 # Gamedev templates
├── docs/                      # Documentation
└── skills-selftest/           # QA framework
```
</details>

## Compatibility

Windows 10/11, macOS and Linux · Node 20+ · Claude Code v1.0+ · Codex CLI 0.172 · Antigravity CLI 1.6.2. Codex and Antigravity were tested against a local mock model, not yet with a real account.

## Attribution

Not a Skill Issue is MIT licensed (see `LICENSE`). The `ue-*` skills shipped by the `unreal-dev` profile
are derived from three upstream collections — [quodsoler/unreal-engine-skills](https://github.com/quodsoler/unreal-engine-skills)
(MIT), [EpicGames/unreal-engine-skills-for-claude-code-plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin)
(MIT), and [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills)
(Apache-2.0). See `ATTRIBUTION.md` for the per-skill provenance, the changes made, and the
required license notices.
