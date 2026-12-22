---
name: skill-issue-status
description: "Show installed Not a Skill Issue profiles, skills, rules and agents from skill-issue-manifest.json."
argument-hint: ""
category: "skill-issue"
user-invocable: true
allowed-tools: Read, Bash, Glob
---
# /skill-issue-status — Show Not a Skill Issue installation status

Show what profiles, skills, rules, and agents are installed in the current project.

## Steps

1. Read `.claude/skill-issue-manifest.json` (`.claude/arcane-manifest.json` in an install made before the rename) in the project root
2. If it doesn't exist, report "No Not a Skill Issue installation found"
3. Display:
   - **Profiles:** list of installed profiles
   - **Installed at:** timestamp
   - **Total skills:** count
   - **Total rules:** count
4. List the actual skill directories in `.claude/skills/` (skip `_templates`)
5. List agent directories in `.claude/agents/`
6. List rule files in `.claude/rules/`

## Output format

```
=== Not a Skill Issue Status ===
Profiles:  backend-typescript + agile + testing
Installed: 2026-05-01T12:00:00Z
Source:    /path/to/Claude-Code-Arcane

Skills (74):
  commit, create-pr, changelog, check, ...

Rules (6):
  data-files, prototype-code, test-standards, ...

Agents (4 dirs):
  quality/ (3), engineering/ (11), management/ (4), product/ (5)
```
