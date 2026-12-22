# ADR-0001: Install into several coding agents from one content tree

## Status

Accepted

## Date

2026-11-28

## Decision Makers

The maintainer.

## Summary

Not a Skill Issue installs only into Claude Code: the installer writes `.claude/` paths by hand in a
dozen modules. The installer gains one descriptor per coding agent and the content tree stays
single, so the same skills, rules, agents and hooks reach Codex CLI, Gemini CLI, Antigravity CLI
and the DeepSeek harness without a fork per agent.

## Context

### Problem Statement

Users work in more than one coding agent. Every agent reads skills in the Agent Skills format,
and each one differs in where the files go, which frontmatter it reads, how hooks are wired and
what a hook receives. Today a second agent would mean a second copy of 454 skills.

### Constraints

- A Claude Code install must not change: same files, same bytes, same manifest.
- `skill-issue update` downloads content from `main` and applies it with the CLI already installed,
  so content on `main` must stay valid for an older CLI.
- No destination CLI offers every piece. Status line and output style exist only in Claude Code.
- Hooks fail open in every agent checked, so the guard is advisory outside Claude Code.

## Decision

1. **One descriptor per agent** under `src/targets/`. A descriptor holds data: the config
   folder, the variable that names the project directory, and later the output folders, the
   frontmatter each agent keeps and its hook format. No module outside `src/targets/` writes an
   agent's folder name; `targets.test.ts` fails when one does.
2. **One content tree.** Skills are copied as they are when they name nothing specific to one
   agent, rewritten mechanically when they only name paths, and changed by a per-agent
   replacement table when their text names a tool. A template exists only where a replacement
   reads badly.
3. **One manifest per agent, one machine registry.** The Claude Code manifest keeps its place
   and its fields.
4. **The installer asks which agent the user works in.** A piece the agent cannot take is
   skipped with a notice, recorded in the manifest and repeated by `doctor`.
5. **Destinations and order.** Refactor with no behavior change, then rollback
   (`update --to <version>`), then Codex CLI, then Gemini CLI and Antigravity CLI, then DeepSeek
   (documentation plus skills and instructions for its harness). Grok Build is out of scope.
6. **Rename.** The package becomes `not-a-skill-issue` and the command `skill-issue`, internal
   files included. The CLI reads the old names and writes the new ones, and `main` keeps bridge
   files for older CLIs, as renamed profiles already do. It ships in a release of its own, after
   rollback.

### Key Interfaces

```ts
interface AgentTarget {
  id: string;
  configDir: string;      // ".claude"
  projectDirVar: string;  // "CLAUDE_PROJECT_DIR"
}
```

The first step ships only these fields, the ones the Claude Code install uses. Output folders
per piece arrive with the first agent that needs them: Codex CLI reads skills from
`.agents/skills`, not from its own config folder, so a field guessed now would be wrong.

## Alternatives Considered

### Skills only, through a shared installer

- **Description**: publish the skills for `.agents/skills` and drop everything else.
- **Pros**: no installer work.
- **Cons**: loses profiles, the guard, rules, agents and the three-way update.
- **Rejection Reason**: profiles per project are what the tool is for.

### A plugin per agent

- **Description**: package Not a Skill Issue as a native plugin of each agent.
- **Pros**: native install and update.
- **Cons**: a plugin is all or nothing per user; permissions and the guard live in user settings
  a plugin may not touch; two install paths drift apart.
- **Rejection Reason**: opposite of per-project profiles. Possible later as an extra channel.

### A copy of the content per agent

- **Description**: one tree per agent, edited by hand.
- **Cons**: every skill change is made once per agent.
- **Rejection Reason**: 314 of 454 skills need no change at all.

## Consequences

### Positive

- Adding an agent is a descriptor and its writers, not a second repository.
- A Claude Code install is checked byte by byte against the previous one in every step.

### Negative

- Content on `main` carries bridge files for as long as an older CLI can run an update.
- Subagents lose tool restrictions where the agent cannot enforce them.

## Risks

| Risk | Probability | Impact | Mitigation |
|------|------------|--------|-----------|
| An older CLI applies renamed content and wires the guard to a missing file | High without bridges | High | Bridge files on `main`; a test that updates with the previous CLI |
| The guard looks active in an agent that ignores its answer | Medium | High | Declared as advisory per agent; `doctor` says so |
| A destination CLI changes its format | Medium | Medium | Minimum host version in the descriptor, checked per release |

## Migration Plan

1. Extract the Claude Code descriptor. No file a user receives changes.
2. Add `update --to <version>` and record the previous version in the manifest.
3. Add one agent per release, behind `--agent`.
4. Rename in its own release.

**Rollback plan**: every step is a separate release. Step 1 changes no output, so reverting the
commit is enough. From step 2 on, `update --to` restores the content of the previous version.

## Validation Criteria

- [ ] The full suite passes with no assertion edited.
- [ ] An isolated install from the branch equals one from `main`, file by file.
- [ ] No fixed config folder name outside `src/targets/`.
