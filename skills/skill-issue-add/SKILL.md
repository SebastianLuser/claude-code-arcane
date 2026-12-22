---
name: skill-issue-add
description: "Add individual skills or entire profiles to the current Not a Skill Issue installation without reinstalling."
category: "skill-issue"
argument-hint: "[skill-name|+profile]"
user-invocable: true
allowed-tools: Read, Write, Edit, Bash, Glob, Grep
---
# /skill-issue-add — Add skills or profiles to current project

Add individual skills or entire profiles to the current Not a Skill Issue installation without reinstalling everything.

## Arguments

`/skill-issue-add [skill-name|+profile] [skill2] [skill3] ...`

Examples:
- `/skill-issue-add` — no args: show what can be added and ask
- `/skill-issue-add docker-setup` — add a single skill
- `/skill-issue-add owasp-top10-check secret-management` — add multiple skills
- `/skill-issue-add +security` — add all skills from the +security profile
- `/skill-issue-add +database` — add all skills from the +database profile

## No arguments

Same criteria as the `skill-issue install` picker: show only what is **not** installed and let the
user choose. Don't list all 400 skills.

1. Read `.claude/skill-issue-manifest.json` (`.claude/arcane-manifest.json` in an install made before the rename) (`profiles`, `installed_skills`)
2. List `profiles/*.yaml` from the source, skip `core.yaml`, the ones already in `profiles`, and bridge files (those with a `renamed_to` field: an old name kept for older CLIs). An installed old name counts as its `renamed_to` profile
3. Print the remaining profiles grouped by their `category` field, in the order of
   `CATEGORY_ORDER` (Backend, Frontend & Design, Mobile, Gamedev, Platform & Quality,
   Project Management, Business, Personal, Utilities), each with its description
4. Say how many individual skills are available on top of that (`/skill-issue-list` shows them)
5. Ask which profiles or skills to add, then continue with the steps below

The CLI does the same thing interactively: `skill-issue add` with no args opens the wizard
(`src/wizard.ts` → `runAddWizard`).

## Steps

1. Read `.claude/skill-issue-manifest.json` to find the `source` path
2. If no manifest, error: "Run `npx not-a-skill-issue install` first"
3. For each argument:
   - If it starts with `+`, it's a profile name:
     - Read `profiles/<name>.yaml` from source
     - Extract skills, rules, and agents lists
     - Copy each skill, rule, and agent directory that isn't already installed
   - Otherwise it's a skill name:
     - Search `skills/` directory in source for a matching folder
     - Copy it to `.claude/skills/<skill-name>/`
4. Update `skill-issue-manifest.json`:
   - Increment `total_skills` count
   - Add profile name to `profiles` array if a profile was added
5. Report what was added:

```
Added 3 skills:
  [ok] docker-setup
  [ok] terraform-init
  [skip] ci-cd-setup (already installed)

Updated skill-issue-manifest.json
COMPLETE
```

A skill that is already installed is skipped, not overwritten. If the user wants to replace a
locally modified copy, ask before writing over it.

## Next step

- `/skill-issue-status` — confirm the manifest came out right
- `/skill-issue-list` — see what else is available
- `/skill-issue-remove` — undo if too much was added
