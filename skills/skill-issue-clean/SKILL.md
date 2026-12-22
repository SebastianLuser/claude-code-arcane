---
name: skill-issue-clean
description: "Remove the entire Not a Skill Issue installation from the current project."
argument-hint: ""
category: "skill-issue"
user-invocable: true
allowed-tools: Read, Bash
---
# /skill-issue-clean — Remove Not a Skill Issue installation from project

Remove the entire Not a Skill Issue installation from the current project. This deletes all skills, rules, agents, hooks, and config installed by Not a Skill Issue.

## Steps

1. Check `.claude/skill-issue-manifest.json` exists (`.claude/arcane-manifest.json` in an install made before the rename), and `.codex/skill-issue-manifest.json` (an install for Codex CLI)
2. If not, report "No Not a Skill Issue installation found" and stop
3. Read the manifest and show what will be removed:

```
This will remove:
  - X skills in .claude/skills/
  - Y rules in .claude/rules/
  - Z agent dirs in .claude/agents/
  - hooks/ directory
  - settings.json
  - skill-issue-manifest.json
```

4. **Ask for confirmation**: "Are you sure? This cannot be undone. (yes/no)"
5. If confirmed, run `npx not-a-skill-issue clean --force` from the project root. It removes both installs; for Codex it moves the skills, docs, agents and hooks to `.codex/.skill-issue-trash/`, takes the Not a Skill Issue block out of `AGENTS.md` and the guard out of `.codex/hooks.json`. Only if `npx` is not available, delete the Claude Code install by hand:
   - Delete `.claude/skills/` directory
   - Delete `.claude/rules/` directory
   - Delete `.claude/agents/` directory
   - Delete `.claude/hooks/` directory
   - Delete `.claude/settings.json`
   - Delete `.claude/docs/` directory
   - Delete `.claude/statusline.sh`
   - Delete `.claude/skill-issue-manifest.json`
6. Report what went, what stayed, and how to come back:

```
Removed Not a Skill Issue from project:
  [ok] 94 skills
  [ok] 8 rules
  [ok] 4 agent dirs
  [ok] hooks/, settings.json, skill-issue-manifest.json

Preserved (not installed by Not a Skill Issue):
  CLAUDE.md, settings.local.json

Run `npx not-a-skill-issue install <profile>` to reinstall.
COMPLETE
```

## Safety

- ALWAYS ask for confirmation before deleting
- If `.claude/` contains files NOT from Not a Skill Issue (e.g., CLAUDE.md, user configs), preserve them
- Only delete directories and files that Not a Skill Issue created (listed in manifest or known paths)

## Next step

This removes **everything**. If the goal was narrower, one of these is the right tool instead:

- `/skill-issue-remove +profile` — drop one profile and only the assets exclusive to it
- `/skill-issue-remove <skill>` — drop individual skills
- `/skill-issue-status` — check what is installed before deciding
- `npx not-a-skill-issue install <profile>` — reinstall with a different combination
