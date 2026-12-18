---
name: skill-issue-list
description: "List all available Not a Skill Issue profiles and skills from the source repo, marking installed ones."
argument-hint: ""
category: "skill-issue"
user-invocable: true
allowed-tools: Read, Bash, Glob, Grep
---
# /skill-issue-list — List available profiles and skills

List all profiles and skills available in the Not a Skill Issue source repo, so you can see what's available to add.

## Steps

1. Read `.claude/skill-issue-manifest.json` (`.claude/arcane-manifest.json` in an install made before the rename) to find the `source` path (Not a Skill Issue repo location)
2. If no manifest, ask the user for the Not a Skill Issue repo path
3. From the source repo, list:
   - **Profiles** from `profiles/*.yaml`, skipping bridge files (those with a `renamed_to` field), grouped by their `category` field (backend, frontend, mobile, gamedev, platform, management, business, personal, utilities)
   - **All skills** in `skills/` directory, grouped by category from SKILL.md frontmatter
4. Mark skills that are already installed in the current project with `[installed]`
5. Close with a one-line summary (`COMPLETE — N profiles, M skills, K installed`)

## Output format

```
=== Available Profiles ===
Backend:
  backend-typescript  Backend TypeScript — Fastify, Prisma, Zod
  backend-go          Backend Go — scaffold, DB, auth, API design
  ...

Project Management:
  agile          Project management — sprints, standups
  jira           Jira via curl/REST API — issues, sprints, boards
  ...

=== Skills by Category ===
skill-issue (5):
  skill-issue-add [installed], skill-issue-clean [installed], skill-issue-list [installed], ...
workflow (12):
  commit [installed], create-pr [installed], changelog [installed], ...
testing (4):
  commit [installed], check [installed], ...
...

COMPLETE — 37 profiles, 427 skills, 52 installed
```

## Next steps

If the user wants something from the list, suggest `/skill-issue-add <skill>` or `/skill-issue-add +<profile>` to install it.
