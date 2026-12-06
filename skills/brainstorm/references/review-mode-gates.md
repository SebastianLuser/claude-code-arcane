# Review Mode Gates

A gate runs only when its agent is installed in `.claude/agents/`. Otherwise skip it and note it as skipped, the same as `lean` mode.

## Phase 4 Gates (Pillars)

If you cannot start subagents, do these steps yourself, taking each agent's role in turn.

- `solo` / `lean` → skip CD-PILLARS and AD-CONCEPT-VISUAL, note skipped
- `full` → spawn both `creative-director` (CD-PILLARS gate) and `art-director` (AD-CONCEPT-VISUAL gate) in parallel via Task. Present verdicts together in two-tab AskUserQuestion (Pillars + Visual anchor). User's visual anchor selection → stored as Visual Identity Anchor.

If CD returns CONCERNS/REJECT on pillars → resolve before visual anchor selection.

## Phase 6 Gates (Scope)

If you cannot start subagents, do these steps yourself, taking each agent's role in turn.

- `solo` / `lean` → skip TD-FEASIBILITY and PR-SCOPE
- `full` → spawn `technical-director` (TD-FEASIBILITY) after tech risks identified, then `producer` (PR-SCOPE) after scope tiers defined. Present assessments, offer adjustments if HIGH RISK/UNREALISTIC.
