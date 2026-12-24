## [5.1.2](https://github.com/SebastianLuser/not-a-skill-issue/compare/v5.1.1...v5.1.2) (2026-12-24)


### Bug Fixes

* keep the installation registry whole when commands run at once ([6227fca](https://github.com/SebastianLuser/not-a-skill-issue/commit/6227fcaa1267a8040a5315ceab6d85f41533f1e7))

## [5.1.1](https://github.com/SebastianLuser/not-a-skill-issue/compare/v5.1.0...v5.1.1) (2026-12-23)


### Bug Fixes

* run the Codex guard from a subfolder on Windows ([4d022c6](https://github.com/SebastianLuser/not-a-skill-issue/commit/4d022c64a9f21bd4098e2e181fe3921137eff05f))

# [5.1.0](https://github.com/SebastianLuser/not-a-skill-issue/compare/v5.0.1...v5.1.0) (2026-12-23)


### Features

* install for Antigravity CLI with --agent antigravity ([bc30e15](https://github.com/SebastianLuser/not-a-skill-issue/commit/bc30e15814051e5305e60985c9000a42dab1fca5))

## [5.0.1](https://github.com/SebastianLuser/not-a-skill-issue/compare/v5.0.0...v5.0.1) (2026-12-22)


### Bug Fixes

* point the CLI, hooks and docs at the renamed repository ([32ccce8](https://github.com/SebastianLuser/not-a-skill-issue/commit/32ccce8b2718f4f175e54853845a801a9b8e31e5))

# [5.0.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v4.0.0...v5.0.0) (2026-12-22)


### Code Refactoring

* rename the package to not-a-skill-issue and the command to skill-issue ([ccbab45](https://github.com/SebastianLuser/claude-code-arcane/commit/ccbab45255b6e8be80a2f6996acd9edbc795f609))


### BREAKING CHANGES

* the package is now not-a-skill-issue and the command is
skill-issue. Run npx not-a-skill-issue instead of npx claude-code-arcane.
Existing installations keep working and migrate on the next update.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>

# [4.0.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.7.0...v4.0.0) (2026-12-07)


* Merge pull request [#100](https://github.com/SebastianLuser/claude-code-arcane/issues/100) from SebastianLuser/refactor/agent-neutral-skills ([824675f](https://github.com/SebastianLuser/claude-code-arcane/commit/824675f818d427ee954b605997094795a3f5f59c))


### Features

* **codex:** clean a Codex install ([e623d05](https://github.com/SebastianLuser/claude-code-arcane/commit/e623d051617f295e4ea94b9f556233777220961d))
* **codex:** install and update skills for Codex CLI ([3c801a9](https://github.com/SebastianLuser/claude-code-arcane/commit/3c801a96d5b4a77f75f77979f703b146c9889edf))
* **codex:** wire the guard into Codex hooks ([776df78](https://github.com/SebastianLuser/claude-code-arcane/commit/776df787a686c5c2eecb1d634be279b51a025dbb))
* **codex:** write rules into AGENTS.md and agents as TOML roles ([87b56ea](https://github.com/SebastianLuser/claude-code-arcane/commit/87b56ea4e1721a85729b7521c2215f3681d44543))


### BREAKING CHANGES

* Arcane installs for Codex CLI too (`install --agent codex`): skills, rules in AGENTS.md, agents as TOML roles and the guard hook. Claude Code installs are unchanged.

# [3.7.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.6.0...v3.7.0) (2026-11-30)


### Bug Fixes

* **update:** let remove and worktree find a version --to installed ([d1c7b9b](https://github.com/SebastianLuser/claude-code-arcane/commit/d1c7b9b61e611eeeccd2db76730bbb156cbb6f02))


### Features

* **update:** go back to an earlier version with --to ([f264dc9](https://github.com/SebastianLuser/claude-code-arcane/commit/f264dc92405f4f1b7031db02f75061daef56cada))

# [3.6.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.5.2...v3.6.0) (2026-11-05)


### Features

* **maintainers:** add arcane-author to create skills and profiles ([7b0f8f5](https://github.com/SebastianLuser/claude-code-arcane/commit/7b0f8f564546d2b026e1c9295779e1bc13a17a97))

## [3.5.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.5.1...v3.5.2) (2026-11-05)


### Performance Improvements

* **hooks:** run one process per hook event ([f536a21](https://github.com/SebastianLuser/claude-code-arcane/commit/f536a210b6b46ca6b3b0eaf9dacc21fb9fdead9d))

## [3.5.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.5.0...v3.5.1) (2026-11-05)


### Bug Fixes

* **agents:** name only agents the same profile installs ([e3a41ce](https://github.com/SebastianLuser/claude-code-arcane/commit/e3a41ced2f65422cd3c879cd41b2732bc99b4c58))

# [3.5.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.4.0...v3.5.0) (2026-11-05)


### Features

* **guard:** ask before a session against a production environment ([0d09db0](https://github.com/SebastianLuser/claude-code-arcane/commit/0d09db07142e7145c4bd08019237a2b2b17cf078))

# [3.4.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.3.0...v3.4.0) (2026-11-05)


### Features

* **rules:** add shell-commands core rule for long-running commands ([1e1f6af](https://github.com/SebastianLuser/claude-code-arcane/commit/1e1f6af845ad2d0fd2e4036c64240bccf4a46614))

# [3.3.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.2.0...v3.3.0) (2026-10-31)


### Bug Fixes

* **cv-ats-export:** keep pdf_file exports inside exports/ with a .pdf suffix ([935495a](https://github.com/SebastianLuser/claude-code-arcane/commit/935495aec1f69260ccee9ed5e7c440b175f79011))


### Features

* **job-hunt:** company career boards, answer bank and assisted ATS submission ([376f26c](https://github.com/SebastianLuser/claude-code-arcane/commit/376f26c465618788f6256c8371fd60d83f4489d0))

# [3.2.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.1.0...v3.2.0) (2026-10-29)


### Features

* **hooks:** settings.json wires the hooks the installed profiles list ([8dc8749](https://github.com/SebastianLuser/claude-code-arcane/commit/8dc8749de98a7f02d11a80212d79ca6dd4882216))

# [3.1.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.0.5...v3.1.0) (2026-10-29)


### Features

* **profiles:** workflow profiles carry the coding practice out of core ([73f9581](https://github.com/SebastianLuser/claude-code-arcane/commit/73f958167ea604454586cc1f3c37be126cfc9a35))

## [3.0.5](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.0.4...v3.0.5) (2026-10-28)


### Bug Fixes

* **skills:** scripts no longer crash, emit broken code or reuse ports ([09b4681](https://github.com/SebastianLuser/claude-code-arcane/commit/09b4681f341d9eab22250065546eb65a7095678f))

## [3.0.4](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.0.3...v3.0.4) (2026-10-28)


### Bug Fixes

* **cli:** worktree, doctor and install report and act on the right paths ([fcb9e84](https://github.com/SebastianLuser/claude-code-arcane/commit/fcb9e8476b95d0b2d8605418dc40beecc258b0ed))

## [3.0.3](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.0.2...v3.0.3) (2026-10-28)


### Bug Fixes

* **skills:** document scripts no longer corrupt or misreport files ([0211b6f](https://github.com/SebastianLuser/claude-code-arcane/commit/0211b6fb7a3ced7b245d58450481920b3c919b6b))

## [3.0.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.0.1...v3.0.2) (2026-10-28)


### Bug Fixes

* **skills:** audit fixes in the Python scripts ([b8f2115](https://github.com/SebastianLuser/claude-code-arcane/commit/b8f2115f3cd70517c5c4c520dda80d3aa7bb5bac))

## [3.0.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v3.0.0...v3.0.1) (2026-10-28)


### Bug Fixes

* **cli:** never lose user files on install, update or remove ([798627e](https://github.com/SebastianLuser/claude-code-arcane/commit/798627e15e8c47384d8ec9d95183814776e2efb3))
* **guard:** ask before cmd rd /s, find -delete and xargs rm; deny copies onto .env ([ee43e4b](https://github.com/SebastianLuser/claude-code-arcane/commit/ee43e4bcd0affdfb974cd762b3ccd331d2006d71))

# [3.0.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.31.0...v3.0.0) (2026-10-27)


* feat(repo)!: rename the career workspace and vault contracts to English ([2e1d837](https://github.com/SebastianLuser/claude-code-arcane/commit/2e1d837763e981fe008b108c8c1069a4f1ad20cd))


### Bug Fixes

* **career-registry:** migrate note structure and bare profile names too ([9bd9e97](https://github.com/SebastianLuser/claude-code-arcane/commit/9bd9e97c4b28d1e1fa46b1d0ed87e8b580cc3a24))
* **repo:** translate what the first pass missed and harden the language test ([42c85a1](https://github.com/SebastianLuser/claude-code-arcane/commit/42c85a1dd82368e524bc306c00acbbe315e864fe))


### Features

* **repo:** translate the whole repo to English, data contracts included ([ebe7b56](https://github.com/SebastianLuser/claude-code-arcane/commit/ebe7b5693d7fd0b8547a2db7dab5bd1b5f8c9639))


### BREAKING CHANGES

* the job-hunt, freelance and second-brain skills read and
write English folder names, frontmatter keys, status values and headings
(01-Profiles, 03-Applications, status: interested, ## Paths, ## Notes...).
A career workspace or vault created before this release must be migrated
first: python .claude/skills/career-registry/scripts/migrate_workspace.py
and python .claude/skills/second-brain/scripts/migrate_vault.py "<vault>",
each a dry run unless --apply. The skill job-aplicar is now job-apply.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_011Rqf5bgUK37iRF46fSHXVe

# [2.31.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.30.0...v2.31.0) (2026-10-27)


### Features

* **job-hunt:** compute job_key in code and check dates and hosts before applying ([b36a94c](https://github.com/SebastianLuser/claude-code-arcane/commit/b36a94cb8d9cc85f77264aed6209747e2a1eb4e9))

# [2.30.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.9...v2.30.0) (2026-10-27)


### Features

* **job-hunt:** treat postings as untrusted data and strip what they hide ([607bed5](https://github.com/SebastianLuser/claude-code-arcane/commit/607bed583685b55dd36c9221705e8bcc0cb45614))

## [2.29.9](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.8...v2.29.9) (2026-10-27)


### Bug Fixes

* **skills:** move android-native-dev's reference sections out of SKILL.md ([c3af738](https://github.com/SebastianLuser/claude-code-arcane/commit/c3af7389b91b01041cc7a36618d14f453a05e62d))

## [2.29.8](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.7...v2.29.8) (2026-10-27)


### Bug Fixes

* **hooks:** run the status line, update check and worktree isolation on Node ([7beb992](https://github.com/SebastianLuser/claude-code-arcane/commit/7beb99257a1007b4f145490599a2ab9aeaff6833))
* **profiles:** ship the skills each profile's skills send work to ([fcdcfb8](https://github.com/SebastianLuser/claude-code-arcane/commit/fcdcfb8376d4c00c57b1bcdca91813e510c7302a))

## [2.29.7](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.6...v2.29.7) (2026-10-27)


### Bug Fixes

* **skills:** repair broken scripts and references, wire up what nothing named ([2693ec6](https://github.com/SebastianLuser/claude-code-arcane/commit/2693ec628c10cc76e2480dbe232bc5cc5f39b5e1))

## [2.29.6](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.5...v2.29.6) (2026-10-26)


### Bug Fixes

* **content:** remove skill files, templates and docs nothing reads ([c25f47c](https://github.com/SebastianLuser/claude-code-arcane/commit/c25f47c3ba24cb22dbc9adf9b5504ce968cc9dba))
* **hooks:** run the guard and the session watch on Node instead of Python ([94c2a4f](https://github.com/SebastianLuser/claude-code-arcane/commit/94c2a4fc5514150a419983a63d52c28797908f76))

## [2.29.5](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.4...v2.29.5) (2026-10-26)


### Bug Fixes

* **skills:** remove 79 scripts no skill mentions ([afd0e80](https://github.com/SebastianLuser/claude-code-arcane/commit/afd0e80d486f44524f68994db7f3b0b8891e1418))

## [2.29.4](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.3...v2.29.4) (2026-10-26)


### Bug Fixes

* **installer:** ship only the docs something installed reads ([463836b](https://github.com/SebastianLuser/claude-code-arcane/commit/463836b83827190e118862d702930b83c0e4cb91))

## [2.29.3](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.2...v2.29.3) (2026-10-26)


### Bug Fixes

* **skills:** make core skills check before naming another profile's skill ([9c2a94a](https://github.com/SebastianLuser/claude-code-arcane/commit/9c2a94a1703982025cfd7bb03ed8f8cae5115980))

## [2.29.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.1...v2.29.2) (2026-10-26)


### Bug Fixes

* **profiles:** install only the agents each profile can use ([60dd53e](https://github.com/SebastianLuser/claude-code-arcane/commit/60dd53ef6943c0a138327a0eaf63a2d303436b4b))

## [2.29.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.29.0...v2.29.1) (2026-10-25)


### Bug Fixes

* point every agent, doc and template at things that exist ([b37ebb5](https://github.com/SebastianLuser/claude-code-arcane/commit/b37ebb53b1060fd40ad6ad0464e98bcec802d6ba))
* remove plugin wiring that skill folders never load ([5aac1c1](https://github.com/SebastianLuser/claude-code-arcane/commit/5aac1c10c1c177924661898b3b877736399ed247))

# [2.29.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.28.3...v2.29.0) (2026-10-25)


### Features

* **linkedin:** explain mode for linkedin-post and a linkedin-carousel skill ([d9a6110](https://github.com/SebastianLuser/claude-code-arcane/commit/d9a611065e39f3295e3c894c9d354f587bd8cbec))

## [2.28.3](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.28.2...v2.28.3) (2026-10-25)


### Bug Fixes

* clear the pending cleanups from the quality pass ([36fdf2e](https://github.com/SebastianLuser/claude-code-arcane/commit/36fdf2e1f9f2b4c6c63652875ffd23bad5b27f5e))

## [2.28.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.28.1...v2.28.2) (2026-10-24)


### Bug Fixes

* **installer:** run skill scripts in Python UTF-8 mode ([3f9e64d](https://github.com/SebastianLuser/claude-code-arcane/commit/3f9e64d6a74b66ef2669083c20fb5f5f0b132d32))

## [2.28.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.28.0...v2.28.1) (2026-10-23)


### Bug Fixes

* **skills:** repair dead references and add a link check ([c8728bd](https://github.com/SebastianLuser/claude-code-arcane/commit/c8728bd5993a390ead29a03c61884d3c712189ee))

# [2.28.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.27.3...v2.28.0) (2026-10-23)


### Features

* **skills:** day-2 operations references for Azure ([9d624ad](https://github.com/SebastianLuser/claude-code-arcane/commit/9d624ada5033e3e1788f6dca0657de9a8b082f99))

## [2.27.3](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.27.2...v2.27.3) (2026-10-21)


### Bug Fixes

* **hooks:** catch go vet type errors in the stop check ([8c302cd](https://github.com/SebastianLuser/claude-code-arcane/commit/8c302cde9226474a864eb00f1df50f5180e94b2f))

## [2.27.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.27.1...v2.27.2) (2026-10-21)


### Bug Fixes

* **update-check:** drop the cached check when the project or CLI changed ([ba60abb](https://github.com/SebastianLuser/claude-code-arcane/commit/ba60abbafacff98c087649d655540123cc098f55))

## [2.27.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.27.0...v2.27.1) (2026-10-20)


### Bug Fixes

* **skills:** rename skills that shadowed native Claude Code commands ([191d130](https://github.com/SebastianLuser/claude-code-arcane/commit/191d130906daa36eb08df35f36842eedfb7e25d0))

# [2.27.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.26.0...v2.27.0) (2026-10-20)


### Features

* **skills:** add LinkedIn post, comment, reply and inbox skills to job-hunt ([312afc6](https://github.com/SebastianLuser/claude-code-arcane/commit/312afc641e26e7a055feb9cd1f173e02d5278a55))

# [2.26.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.25.0...v2.26.0) (2026-10-20)


### Features

* **skills:** add web-animation, ui-polish and click-path-audit ([4b242f7](https://github.com/SebastianLuser/claude-code-arcane/commit/4b242f7ced48dff4f55452f9b7a12ee325c553a3))

# [2.25.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.24.0...v2.25.0) (2026-10-19)


### Features

* **skills:** add cloudflare, vercel-deploy and firebase ([43419ac](https://github.com/SebastianLuser/claude-code-arcane/commit/43419ac148dc2ee9d0b8e44c868d7b7e2c635600))

# [2.24.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.23.0...v2.24.0) (2026-10-19)


### Features

* **skills:** day-2 operations references for GCP ([2b42374](https://github.com/SebastianLuser/claude-code-arcane/commit/2b42374e00be7d019fb30cbe3a76f98be287e995))

# [2.23.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.22.0...v2.23.0) (2026-10-19)


### Features

* **skills:** day-2 operations references for AWS ([a95e6ac](https://github.com/SebastianLuser/claude-code-arcane/commit/a95e6ac0ed8bfdedf52637322993725da3fca7cf))

# [2.22.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.21.0...v2.22.0) (2026-10-19)


### Features

* **skills:** add database-ops for PostgreSQL, MySQL, MongoDB and Redis ([316997f](https://github.com/SebastianLuser/claude-code-arcane/commit/316997fc22129325b0c4e48cf26cb207a25ad0f1))
* **skills:** Prometheus alert rules and Datadog in observability-setup ([c493cb8](https://github.com/SebastianLuser/claude-code-arcane/commit/c493cb88d845014a9b69e2b525683f9815137248))

# [2.21.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.20.0...v2.21.0) (2026-10-19)


### Features

* **skills:** CDN providers, compose debugging, batch pricing and AI red team ([ba70630](https://github.com/SebastianLuser/claude-code-arcane/commit/ba706306a131a1c0347efd07b79d7a71fb4daad0))
* **skills:** incident playbooks, MySQL/MongoDB backups, DR tests and runbook checks ([a723ba0](https://github.com/SebastianLuser/claude-code-arcane/commit/a723ba005e6d0e6d4864c7f1974d5836bcbcbd7a))

# [2.20.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.19.0...v2.20.0) (2026-10-19)


### Features

* **skills:** add threat-modeling and devcontainers ([3a25290](https://github.com/SebastianLuser/claude-code-arcane/commit/3a2529033fddde488eec78d019ee38a1e112757c))
* **skills:** runtime hardening, blue-green, alerting and vector DB ops ([d420ad5](https://github.com/SebastianLuser/claude-code-arcane/commit/d420ad557c9e1dc00be0512ba23f4cf5e9b6c0ac))

# [2.19.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.18.2...v2.19.0) (2026-10-18)


### Features

* **output-style:** reply in the user's language ([31116fd](https://github.com/SebastianLuser/claude-code-arcane/commit/31116fda397df4c8b4df28b05e54f2ba0bbe8705))
* **skills:** add coding-agent-guardrails, llm-evals and supply-chain-security ([9d9c233](https://github.com/SebastianLuser/claude-code-arcane/commit/9d9c233ef6e74ea373872aba17eb90d0b5974d5d))
* **skills:** harden CI workflows and dependency audits ([ccc72d4](https://github.com/SebastianLuser/claude-code-arcane/commit/ccc72d462721f81ddc5617c314ef64ede92330a4))
* **skills:** harden LLM apps, agents and MCP servers ([8b67bcf](https://github.com/SebastianLuser/claude-code-arcane/commit/8b67bcf962d633646b46bc3e3556a2873685a5c4))

## [2.18.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.18.1...v2.18.2) (2026-10-18)


### Bug Fixes

* **session:** keep the progress file in .arcane/session-state ([59169b4](https://github.com/SebastianLuser/claude-code-arcane/commit/59169b494637e8861b81533747db30470e8ffc32))

## [2.18.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.18.0...v2.18.1) (2026-10-18)


### Bug Fixes

* **hooks:** guard commands Claude runs through PowerShell ([79c7396](https://github.com/SebastianLuser/claude-code-arcane/commit/79c739662c4d9548b63fa775fbeb28f89a368649))
* **hooks:** read backslash paths the same way on every OS ([ca8084a](https://github.com/SebastianLuser/claude-code-arcane/commit/ca8084a0b13c521e7a31da1bcea14caa8eb62e3b))
* **installer:** run the guard on PowerShell in new and existing installs ([8471beb](https://github.com/SebastianLuser/claude-code-arcane/commit/8471beb1210c578bf3c4e2281f99fb0ce61f56e9))

# [2.18.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.17.0...v2.18.0) (2026-10-17)


### Features

* **skills:** rename security-audit to game-security-audit, games only ([e01d48e](https://github.com/SebastianLuser/claude-code-arcane/commit/e01d48e8c17c5393c7b8fe5672b02b50dc732f16))

# [2.17.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.16.0...v2.17.0) (2026-10-16)


### Bug Fixes

* **update:** narrow the old Bash(gh *) allow in existing installs ([4b033be](https://github.com/SebastianLuser/claude-code-arcane/commit/4b033befa1c3f68e84855cbf9e430f21be836293))


### Features

* **cli:** add arcane doctor to check that an install works ([cd36de9](https://github.com/SebastianLuser/claude-code-arcane/commit/cd36de93baad06f6e5e47151eb2902fc6d6d1651))

# [2.16.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.15.0...v2.16.0) (2026-10-16)


### Features

* **profiles:** ship playwright-pro with the web profiles ([a6d3785](https://github.com/SebastianLuser/claude-code-arcane/commit/a6d37851f1c6dd2384a96e7b3a00e797e178b10f))
* **rules:** review a finished goal with a fresh subagent ([9aab70b](https://github.com/SebastianLuser/claude-code-arcane/commit/9aab70bf1a26af19d8bfe9ba9d7e75b7c651637b))

# [2.15.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.14.0...v2.15.0) (2026-10-16)


### Features

* **hooks:** watch the session for loops, scope and unchecked edits ([84d7c3e](https://github.com/SebastianLuser/claude-code-arcane/commit/84d7c3eccc33380f27d7f8901affedb090ee21d5))
* **installer:** wire the session watch and feed it the real context window ([615d212](https://github.com/SebastianLuser/claude-code-arcane/commit/615d212d96744c180fe9f84f7670382ec58d2772))

# [2.14.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.13.0...v2.14.0) (2026-10-16)


### Features

* **hooks:** leave finished worktrees and tell a session where it is ([df0531f](https://github.com/SebastianLuser/claude-code-arcane/commit/df0531feef6801649682f8f21dfcf36de006851b))
* **session:** keep the progress file in .claude/session-state ([0615ce5](https://github.com/SebastianLuser/claude-code-arcane/commit/0615ce5289751044a749a034b1ef99bcbfd7e058))

# [2.13.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.12.0...v2.13.0) (2026-10-16)


### Features

* **hooks:** add a guard that parses commands before they run ([fb2369a](https://github.com/SebastianLuser/claude-code-arcane/commit/fb2369a49d305a08150d323dc5bdb38864af7044))
* **installer:** anchor hook paths on $CLAUDE_PROJECT_DIR and wire the guard ([1155f43](https://github.com/SebastianLuser/claude-code-arcane/commit/1155f4309f6ce49380ea611605710cc013e130ad))

# [2.12.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.11.0...v2.12.0) (2026-10-16)


### Features

* **output-style:** shape answers for ADHD readers as well ([66351f7](https://github.com/SebastianLuser/claude-code-arcane/commit/66351f7fb9399eec97c650fb547826c4d7097152))
* **rules:** add verification, agent-delegation and git-worktrees core rules ([2ffe8ef](https://github.com/SebastianLuser/claude-code-arcane/commit/2ffe8ef0a6b4093f0171ff28a327509b7e30cff0))
* **rules:** say what counts as evidence in each domain rule ([81cec94](https://github.com/SebastianLuser/claude-code-arcane/commit/81cec94f21ae8cbe44c87e2aaa29d9aa4ba969b3))

# [2.11.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.10.0...v2.11.0) (2026-10-11)


### Bug Fixes

* **global:** refuse to rewrite a malformed settings.json ([fa1a15b](https://github.com/SebastianLuser/claude-code-arcane/commit/fa1a15be969fe56fd865319df30b4e3bd985285e))
* **rules:** align the narrative dialogue limit with the VN rule at 200 ([3cc5f60](https://github.com/SebastianLuser/claude-code-arcane/commit/3cc5f60b0836c6a817018ca8af3b9ebf981499dc))
* **skill-test:** drop the ask-before-write static check ([28e504f](https://github.com/SebastianLuser/claude-code-arcane/commit/28e504f29ab2114d8f27f732d3fd148ccd3dc2be))
* **skills:** complete the skill catalog and the frontmatter it relies on ([5665fdf](https://github.com/SebastianLuser/claude-code-arcane/commit/5665fdfd60766ce663c26060d8f042d873f12ac1))
* **skills:** make the five-bullet limit a guide that never drops a critical finding ([466bf55](https://github.com/SebastianLuser/claude-code-arcane/commit/466bf554d862d55350c0d1cfb86caea4520779e6))
* **worktree:** ship the isolation skills with the profiles that run Docker ([f0a1589](https://github.com/SebastianLuser/claude-code-arcane/commit/f0a15894c6c064088c1fe55150f7145e04f5848a))


### Features

* **skills:** give the ten evaluator skills that lacked one a verdict ([26e9682](https://github.com/SebastianLuser/claude-code-arcane/commit/26e968235dbaf4babd7c93aa15c348639f7e6b8d))

# [2.10.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.9...v2.10.0) (2026-10-10)


### Bug Fixes

* **profiles:** keep bridge files under the old names for pre-rename CLIs ([921c351](https://github.com/SebastianLuser/claude-code-arcane/commit/921c35119ea3b4bf5a25bbdabe369bc922e71a3f))


### Features

* **profiles:** name stack profiles by platform and technology ([ce89d4a](https://github.com/SebastianLuser/claude-code-arcane/commit/ce89d4a25b1f6ba28d6efe7e84a27343b1e734f5))

## [2.9.9](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.8...v2.9.9) (2026-10-10)


### Bug Fixes

* **content:** remove stale facts and dated prompting found by a prompt audit ([f6d0cf0](https://github.com/SebastianLuser/claude-code-arcane/commit/f6d0cf0abef40682a5ea7b5546c740787267c2bb))
* **rules:** install the LLM rule with backend-go as llm-code ([8fbac31](https://github.com/SebastianLuser/claude-code-arcane/commit/8fbac317376dd0243878db501ce996df705e3478))
* **skills:** price current Claude models in the cost estimators ([352e062](https://github.com/SebastianLuser/claude-code-arcane/commit/352e0623123de5833e6734fa785e71c06c004429))
* **skills:** reach playwright-pro and self-improving-agent sub-skills through their parent ([4cc9dff](https://github.com/SebastianLuser/claude-code-arcane/commit/4cc9dffe71c406d1e12ccdb041587b3607a301b2))
* **skills:** read the engine from the project in the last four skills ([120c8eb](https://github.com/SebastianLuser/claude-code-arcane/commit/120c8eb0ddee200acea6e2f29b0f04e3118b6b5a))
* **skills:** route the remaining skills to skills and files that exist ([eb2eea0](https://github.com/SebastianLuser/claude-code-arcane/commit/eb2eea0eed4e1ba8964a1944548cb9ae9b386a4e))
* **skills:** stop pricing and advising prompts from 2023 in the prompt tools ([429247d](https://github.com/SebastianLuser/claude-code-arcane/commit/429247db70689e3df86fc1bfdf7b78cab3e10195))
* **update:** keep .claude/docs/ current like the other installed content ([f753c03](https://github.com/SebastianLuser/claude-code-arcane/commit/f753c030b73c89d5f3d035f0460954ba8d8c69a4))

## [2.9.8](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.7...v2.9.8) (2026-09-09)


### Bug Fixes

* **statusline:** point the global install at the script it owns ([1a8aada](https://github.com/SebastianLuser/claude-code-arcane/commit/1a8aada612e7f2bad2d60450306c0d51887f6b65))

## [2.9.7](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.6...v2.9.7) (2026-09-08)


### Bug Fixes

* make a first-time npx install survivable ([964ef8e](https://github.com/SebastianLuser/claude-code-arcane/commit/964ef8eef9d4ea6a1e593eac189bceb79650174d))

## [2.9.6](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.5...v2.9.6) (2026-09-07)


### Bug Fixes

* **rules:** make code-comments the only authority on comments ([99bb84e](https://github.com/SebastianLuser/claude-code-arcane/commit/99bb84e7612630ae67d4942b378ccd1881d4cf64))

## [2.9.5](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.4...v2.9.5) (2026-09-07)


### Bug Fixes

* **update:** record the hash Arcane shipped, not the customized one on disk ([921c89d](https://github.com/SebastianLuser/claude-code-arcane/commit/921c89d25eb8167e1efbcd27ae233faf3beb85c8))

## [2.9.4](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.3...v2.9.4) (2026-09-07)


### Bug Fixes

* **add:** keep content_hashes instead of rebuilding the manifest ([1ecce98](https://github.com/SebastianLuser/claude-code-arcane/commit/1ecce98ebcb8a480dd4b748f41606badec9fb0fd))
* **cache:** resolve the arcane home in one place, honouring ARCANE_HOME ([4a7a24d](https://github.com/SebastianLuser/claude-code-arcane/commit/4a7a24d6a28df1abfe94be75f590c79d8428dca5))

## [2.9.3](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.2...v2.9.3) (2026-09-07)


### Bug Fixes

* **update:** resolve the content version once per run, never fabricate it ([ef78ecf](https://github.com/SebastianLuser/claude-code-arcane/commit/ef78ecf6c5ab17f1a51ea6ae27ef9fa161594798))

## [2.9.2](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.1...v2.9.2) (2026-09-07)


### Bug Fixes

* **update:** only remove content the manifest owns ([d6eec05](https://github.com/SebastianLuser/claude-code-arcane/commit/d6eec05475bb491c8853078d9920c7dc4544e7b3))

## [2.9.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.9.0...v2.9.1) (2026-09-04)


### Bug Fixes

* **deps:** patch the two vulnerabilities that reach users ([ec0e25c](https://github.com/SebastianLuser/claude-code-arcane/commit/ec0e25cfd57ce15bf13896bee91ca22d6c3a58cf))

# [2.9.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.8.0...v2.9.0) (2026-09-04)


### Bug Fixes

* **settings:** point this repo's status line at its own hooks/statusline.sh ([3b180da](https://github.com/SebastianLuser/claude-code-arcane/commit/3b180daed519095f246b1db3d0038698efa28b80))
* **tests:** pin ARCANE_HOME so npm test cannot write to real installs ([a3836cc](https://github.com/SebastianLuser/claude-code-arcane/commit/a3836cce4820b5651a92df9ad38d00510a74ec38))
* **update:** refresh statusline.sh and output-styles, and honor --force ([9ebdb20](https://github.com/SebastianLuser/claude-code-arcane/commit/9ebdb2070501837607d7998fe426cd6578c1cbcd))
* **update:** sync unhashed files past the version gate and activate the style ([0a998be](https://github.com/SebastianLuser/claude-code-arcane/commit/0a998be8ab6cc8848862c83ed547377ab0dd3a8d))


### Features

* **core:** ship the arcane output style and a code-comments rule ([2a981bf](https://github.com/SebastianLuser/claude-code-arcane/commit/2a981bf847d8c41143da1353dd230f98ca7f7e11))


### Performance Improvements

* **statusline:** cut ~2s of process spawns from the status line ([108afe4](https://github.com/SebastianLuser/claude-code-arcane/commit/108afe409f3a51e54e22587317bbebeba04f3e07))

# [2.8.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.7.1...v2.8.0) (2026-08-27)


### Bug Fixes

* **agents:** close the last 62 dead delegations and empty the allowlist ([99b4d63](https://github.com/SebastianLuser/claude-code-arcane/commit/99b4d63d662e7e1b516984635f0a8f4ccd1ee366))
* **agents:** give every description an invocation trigger ([e152e52](https://github.com/SebastianLuser/claude-code-arcane/commit/e152e524609e7f2cf935945cb041a35b2c092774))
* **agents:** make the three MCP wildcards verify instead of assume ([fd4f11e](https://github.com/SebastianLuser/claude-code-arcane/commit/fd4f11e5312f4cccb814cf2225fbc6413e2eea50))
* **agents:** normalise tier budgets and put the two drifted docs under test ([e9830b8](https://github.com/SebastianLuser/claude-code-arcane/commit/e9830b8401f287e0f7ccf74b59de47039343d9fb))
* **agents:** repair the blocks the regex removal mangled, and gate against it ([86c39a2](https://github.com/SebastianLuser/claude-code-arcane/commit/86c39a23c23f63e3c1413b8a229586ca13959ecd))
* **agents:** split consultants from executors so executors can actually write ([3ee64d8](https://github.com/SebastianLuser/claude-code-arcane/commit/3ee64d8445384fe4d5dbb87198d8698bddfb676d))
* **agents:** wire agent invocation and add the integrity gate that was missing ([2433324](https://github.com/SebastianLuser/claude-code-arcane/commit/24333240ba658d7808a62729a5cb9fa3e62def0b))
* **skills:** align frontmatter with the official Claude Code contract ([f981fd0](https://github.com/SebastianLuser/claude-code-arcane/commit/f981fd0494ae720313ec017e92ee6b1c378feae0))


### Features

* **agents:** granular agent entries in profiles, and wire the 44 specs to CI ([72aeb1c](https://github.com/SebastianLuser/claude-code-arcane/commit/72aeb1c4e3aeb628c6637899fca05219ffaf0a69))

## [2.7.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.7.0...v2.7.1) (2026-08-20)


### Bug Fixes

* **self-update:** npm self-update never ran on Windows ([13cd7cb](https://github.com/SebastianLuser/claude-code-arcane/commit/13cd7cbfdc9dc38f3c5e0fee3526b8806ebac272))

# [2.7.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.6.1...v2.7.0) (2026-08-20)


### Features

* **add:** open an interactive picker when add gets no arguments ([d87523e](https://github.com/SebastianLuser/claude-code-arcane/commit/d87523e0701741ef917792fe8954bf5a93e30095))
* **blender:** add the blender profile — modeling, materials, animation, validated export ([a79ca03](https://github.com/SebastianLuser/claude-code-arcane/commit/a79ca035245f3c5556204d89ff866debbe6a189d))
* gate 3D exports on commit, hand off Meshy to Blender, add fiverr-gig ([b01fbf8](https://github.com/SebastianLuser/claude-code-arcane/commit/b01fbf88274a19c7b3d64ad27cd6e021f684760c))

## [2.6.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.6.0...v2.6.1) (2026-08-18)


### Bug Fixes

* **update-check:** compare like with like, and check the CLI version too ([fe734ce](https://github.com/SebastianLuser/claude-code-arcane/commit/fe734ce9bff14ec37e22d75fc38e64ba7b17f098))

# [2.6.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.5.0...v2.6.0) (2026-08-18)


### Features

* **profiles:** add meshy profile for 3D asset production ([c550bf2](https://github.com/SebastianLuser/claude-code-arcane/commit/c550bf24aff143ce0284457b4c70c9b356935069))

# [2.5.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.4.0...v2.5.0) (2026-08-13)


### Features

* **install:** interactive wizard with stack auto-detection ([ae0b9b8](https://github.com/SebastianLuser/claude-code-arcane/commit/ae0b9b8a67146faa22258f30c9d33bf7e4fffbf9))
* **profiles:** replace base/addon split with thematic categories ([5bcddab](https://github.com/SebastianLuser/claude-code-arcane/commit/5bcddab2e9081e6d6505ac00b6345dd3b57eed4a))

# [2.4.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.3.0...v2.4.0) (2026-08-13)


### Bug Fixes

* **agents:** add the three ue-* sub-specialists unreal-specialist delegates to ([9b52708](https://github.com/SebastianLuser/claude-code-arcane/commit/9b527081c9d7166a96a299c2658a1b0adfb4db58))


### Features

* **hooks:** detect Unreal projects on session start ([dfb66ae](https://github.com/SebastianLuser/claude-code-arcane/commit/dfb66ae6b70f40dda226f18027aefe574005a5d8))
* **install-mcp:** handle Unreal's engine-provided MCP alongside Unity ([96fe518](https://github.com/SebastianLuser/claude-code-arcane/commit/96fe51817015d69d31aebc84088c774c9a55dd0b))
* **unreal:** add the unreal-dev profile with 29 ue-* skills ([011a3f1](https://github.com/SebastianLuser/claude-code-arcane/commit/011a3f1992f1ac515acf9595cfc568f2824a6d21))
* **unreal:** add ue-naming-conventions from the Gamemakin style guide ([301880e](https://github.com/SebastianLuser/claude-code-arcane/commit/301880e25c8ebd71987e96387fbf74650d313574))

# [2.3.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.2.0...v2.3.0) (2026-08-12)


### Bug Fixes

* **cli:** stop update and remove from reporting work they never did ([4473090](https://github.com/SebastianLuser/claude-code-arcane/commit/44730906cd0f62e349841bc728a09105498d9825))
* **docs:** name the published package in every install instruction ([2cc21ec](https://github.com/SebastianLuser/claude-code-arcane/commit/2cc21ecbc0bb949715857d6594426f47fd17be72))
* **freelance-kickoff:** repair a word split in the acceptance criteria step ([cd5140d](https://github.com/SebastianLuser/claude-code-arcane/commit/cd5140d3d23809d69b14cb1916b2c6b58f8074d5))
* **freelance-scan:** filter by relevance, GetOnBrd search only ranks ([8f2a088](https://github.com/SebastianLuser/claude-code-arcane/commit/8f2a0887d134f15e0490e106a8248f741a6d5c84))
* **freelance-scan:** split search terms on commas, not only spaces ([03eaf18](https://github.com/SebastianLuser/claude-code-arcane/commit/03eaf18b9de6d876f9a41c11c940a9df0d9c8d69))
* **freelance:** source projects from public keyless APIs, not a per-user key ([6cb1c73](https://github.com/SebastianLuser/claude-code-arcane/commit/6cb1c738a55f0ca83501fd38421746d750ff02e4))


### Features

* **career:** add /career-registry for traceability across job hunt and freelance ([0dfe091](https://github.com/SebastianLuser/claude-code-arcane/commit/0dfe0914be20c14c8f04ebb482c4ce75e305e873))
* **freelance-scan:** expand category searches into the words clients write ([6ef3a93](https://github.com/SebastianLuser/claude-code-arcane/commit/6ef3a932d9345e6cbb0d48fe9b81421d6f368c3f))
* **freelance-scan:** reach the marketplaces through WebSearch, and open the door for API keys ([84a46f3](https://github.com/SebastianLuser/claude-code-arcane/commit/84a46f33b1828387ef2c125d15087835335dbfce))
* **freelance:** add +freelance profile for Upwork project hunting ([6612336](https://github.com/SebastianLuser/claude-code-arcane/commit/66123369545fcba3853a855eb9ff500c6b462e5e))
* **freelance:** close the loop from won contract to delivered work ([01dd077](https://github.com/SebastianLuser/claude-code-arcane/commit/01dd0774aed710b4f339dab6f58de97d647d9f87))
* **job-hunt:** add 4 fresh-context career agents ([97ecfa8](https://github.com/SebastianLuser/claude-code-arcane/commit/97ecfa8139158c5cf159615381d74d0973b81211))

# [2.2.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.1.0...v2.2.0) (2026-08-08)


### Features

* audio profile — game audio end-to-end ([76941ed](https://github.com/SebastianLuser/claude-code-arcane/commit/76941edc6937f6df0fce3fd9ef68057c11cba751))

# [2.1.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v2.0.0...v2.1.0) (2026-08-04)


### Bug Fixes

* **ci:** group concurrency by branch name so a push really runs once ([54a83b7](https://github.com/SebastianLuser/claude-code-arcane/commit/54a83b729c9a82213880cf02de0bf44098040d38))
* **ci:** scope the concurrency group per event, not per branch ([1ce5273](https://github.com/SebastianLuser/claude-code-arcane/commit/1ce52739a7182f29b51af68b00b6164fc6911b72)), closes [#7](https://github.com/SebastianLuser/claude-code-arcane/issues/7)


### Features

* related notes, doc-count and python-floor guards, .base dashboard ([f4fe5c6](https://github.com/SebastianLuser/claude-code-arcane/commit/f4fe5c65deedf0ad247aaa31edfb2498183092e1))
* **second-brain:** add a hot context cache, note maturity, and cross-project reads ([9b1669f](https://github.com/SebastianLuser/claude-code-arcane/commit/9b1669f2b9808d2815a653fa34acd62531274bd0))
* **second-brain:** add Obsidian second brain profile ([882c836](https://github.com/SebastianLuser/claude-code-arcane/commit/882c83680efcb3d345888486423fad3d73f2d176))
* **second-brain:** resolve paths by role, add ranked recall, cache the inventory ([f4c9c7c](https://github.com/SebastianLuser/claude-code-arcane/commit/f4c9c7c8bbf27a4388598cdec50ed9a1141bdf7a))
* **second-brain:** who-writes-what classes, a code bridge, and sync rules ([03236d2](https://github.com/SebastianLuser/claude-code-arcane/commit/03236d20fdcee3aa55e1b26056021a0334c5497d))

# [2.0.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.4.0...v2.0.0) (2026-07-27)


* refactor(job-scrape)!: port both search CLIs from TypeScript to Python ([4a30a3e](https://github.com/SebastianLuser/claude-code-arcane/commit/4a30a3e7b30cbf616d01b860620172c602e5c6cf))


### Bug Fixes

* **cv-ats-export:** tell a missing verify_pdf.py apart from a missing pypdf ([f2b907e](https://github.com/SebastianLuser/claude-code-arcane/commit/f2b907e4f844725abe2b967941cef78d5fb98a0d))
* **installer:** skip Python bytecode when copying skill assets ([525967d](https://github.com/SebastianLuser/claude-code-arcane/commit/525967d0270058b9cb5967c932a4969b23e4ea27))
* **job-scrape:** accept share-button LinkedIn URLs in detail ([7f874e7](https://github.com/SebastianLuser/claude-code-arcane/commit/7f874e71007214540c5814561f8c5e9d46848cea))
* **job-scrape:** read published dates as UTC in the jobage filter ([fa8e4d7](https://github.com/SebastianLuser/claude-code-arcane/commit/fa8e4d73e68fb1b3f8071cbdd15b1da53882d6e2))


### Features

* **cv-ats-export:** add ATS text-layer verification to PDF export ([dd79cc9](https://github.com/SebastianLuser/claude-code-arcane/commit/dd79cc966f88fc3e2ab38a8ebfcc1b51f4f1ad5f))
* **job-hunt:** adopt extended application-state vocabulary and route to new skills ([4a39add](https://github.com/SebastianLuser/claude-code-arcane/commit/4a39add45301841625581ad4a42bb54442c51a8f))
* **job-scrape:** confirm the LinkedIn ToS warning before running the CLIs ([294d905](https://github.com/SebastianLuser/claude-code-arcane/commit/294d9054b8c1014bde5babdce928da6d61570102))
* **profiles:** add job-search tooling suite to job-hunt profile ([b4b061a](https://github.com/SebastianLuser/claude-code-arcane/commit/b4b061a8d724a2f9b4e94c40e83890d564ee9fd8))
* **rules:** add drafter-reviewer rule for CV and cover review ([8467c38](https://github.com/SebastianLuser/claude-code-arcane/commit/8467c38b2b0e7af98838c3a4d91c3bb0dd36b8c4))
* **skills:** add job-aplicar, job-outcome and job-upskill skills ([0401ca7](https://github.com/SebastianLuser/claude-code-arcane/commit/0401ca7e0c79b9e619ad064bb726a31d646b3fd3))
* **skills:** add job-scrape skill with bundled linkedin/getonbrd CLIs ([562bd7b](https://github.com/SebastianLuser/claude-code-arcane/commit/562bd7bd261567efcfaaa17c871f80e47a3f0824))


### Performance Improvements

* **job-scrape:** add --brief to trim JD text from GetOnBoard search ([f2309e5](https://github.com/SebastianLuser/claude-code-arcane/commit/f2309e59ffd670894829a0730763d71733e2bffd))


### BREAKING CHANGES

* the CLI paths changed from
scripts/<portal>-search/cli.ts to scripts/<portal>_search.py, and the profile's
Bash permissions moved from node to python. Reinstall the job-hunt profile.

Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>

# [1.4.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.3.0...v1.4.0) (2026-06-22)


### Features

* **ecommerce:** add language-agnostic +ecommerce addon profile ([4ccfc38](https://github.com/SebastianLuser/claude-code-arcane/commit/4ccfc387e7ae48672a3ce5ddbc18bf778f68c883))

# [1.3.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.2.0...v1.3.0) (2026-06-21)


### Features

* **skills:** add .NET/C# backend skill set ([3775260](https://github.com/SebastianLuser/claude-code-arcane/commit/377526032a05c2a97790a3a4396cbeada6071c1e))
* **skills:** add install-mcp skill for Unity MCP setup ([5290038](https://github.com/SebastianLuser/claude-code-arcane/commit/52900386844a18d91a3c4f9135e27c2be0be396f))
* **skills:** add job-hunt skillset (12 skills + profile) ([d5329e2](https://github.com/SebastianLuser/claude-code-arcane/commit/d5329e211a273719ded43639aa582b98c5dfc7ac))

# [1.2.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.1.1...v1.2.0) (2026-06-19)


### Features

* **update:** make 'arcane update' a machine-wide general update ([0ec4bdb](https://github.com/SebastianLuser/claude-code-arcane/commit/0ec4bdb3c0582ba2b60a384d05d27153ce7930a7))

## [1.1.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.1.0...v1.1.1) (2026-06-16)


### Bug Fixes

* **statusline:** derive context % from real session window, not hardcoded limit ([e9b835f](https://github.com/SebastianLuser/claude-code-arcane/commit/e9b835f457a69a9bbc371da382d7673abce10113))

# [1.1.0](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.0.1...v1.1.0) (2026-06-12)


### Features

* add backend-nestjs and backend-nextjs profiles with skills, rules and agents ([39e11f2](https://github.com/SebastianLuser/claude-code-arcane/commit/39e11f29825645afa64d686a5da7da853ba939b8))

## [1.0.1](https://github.com/SebastianLuser/claude-code-arcane/compare/v1.0.0...v1.0.1) (2026-06-05)


### Bug Fixes

* add/remove commands now handle full profile assets (rules, agents, statusline, permissions) ([2425ea9](https://github.com/SebastianLuser/claude-code-arcane/commit/2425ea93e3b41cc28d4b7622e6cf1a58dfaa814e))

# 1.0.0 (2026-06-03)


* feat!: migrate from Python CLI to npx arcane (TypeScript) ([9d35646](https://github.com/SebastianLuser/claude-code-arcane/commit/9d35646c1ccceac95de8e50ab70f89fc8942065c))


### Bug Fixes

* add frontmatter to arcane-* skills for lazy loading ([20ba1a6](https://github.com/SebastianLuser/claude-code-arcane/commit/20ba1a65f6f73a2ba2ce6d4357b93964335d1808))
* add type annotations to test files for strict typecheck ([a971bbd](https://github.com/SebastianLuser/claude-code-arcane/commit/a971bbda8ba7c0cc63ccd4b21bfb029a343bcc8d))
* correct directory-structure.md to show agents at repo root, not .claude/ ([0b9abfe](https://github.com/SebastianLuser/claude-code-arcane/commit/0b9abfe7128e292f3849b8e006b43e6159d62b6f))
* drop Node 18 from CI matrix — Vitest 4.x requires Node >=20 ([f87b655](https://github.com/SebastianLuser/claude-code-arcane/commit/f87b655b4aaed06fde31c5580147f20d5cbacfd2))
* relax currentBranch assertion and add timeout for git tests ([cfb2342](https://github.com/SebastianLuser/claude-code-arcane/commit/cfb23420d350ae6b9c4b7994d605da25e216e9e9))
* resolve Windows test flakiness and stderr warnings ([72d42c0](https://github.com/SebastianLuser/claude-code-arcane/commit/72d42c0adadbf5913599f411cf6ba3e93db927cc))
* retry npm publish with bypass-2FA token ([62a78d5](https://github.com/SebastianLuser/claude-code-arcane/commit/62a78d5cd6124db2f3cf2aa186fac3fca392001c))
* **statusline:** convert MSYS paths to Windows paths for python resolution ([23493d9](https://github.com/SebastianLuser/claude-code-arcane/commit/23493d9121c5138b850202cabbd7023a53eea391))
* **statusline:** count accessible skills/agents (global + project), not source catalog ([e635bd7](https://github.com/SebastianLuser/claude-code-arcane/commit/e635bd7bf51162f0feec602d6df6161c8fbf4190))
* **statusline:** show ctx as tokens / limit (pct), keep pct consistent ([a3ea541](https://github.com/SebastianLuser/claude-code-arcane/commit/a3ea54147661302624e47179db710708ff88bffb))
* trigger first npm publish with NPM_TOKEN configured ([18e2b58](https://github.com/SebastianLuser/claude-code-arcane/commit/18e2b58c510a347ebf50095fbb1c66746255b1b9))
* UTF-8 encoding on Windows CLI, rewrite README in English ([41ebb47](https://github.com/SebastianLuser/claude-code-arcane/commit/41ebb47a5453245b483006449983bdc190e92cf5))


### Features

* add 156 audited skills across 16 categories with MiniMax lazy loading ([02848c9](https://github.com/SebastianLuser/claude-code-arcane/commit/02848c993e2317ac4e87d36d5bf07fb4720902ad))
* add 21 agents across 5 new divisions and wire into profile system ([d55a5dd](https://github.com/SebastianLuser/claude-code-arcane/commit/d55a5ddcbfc74c66fe062b279903104e7654c3fa))
* add agent count to statusline, change model icon ([4b03940](https://github.com/SebastianLuser/claude-code-arcane/commit/4b03940345271300f1384f521d0535c30857a2d3))
* add auto-release, smart update, and hybrid content distribution ([bd0b3bb](https://github.com/SebastianLuser/claude-code-arcane/commit/bd0b3bb70dca9936aaad4b117a92aacc7c5f3ec8))
* add global hooks command and harden all hook scripts ([0b754ed](https://github.com/SebastianLuser/claude-code-arcane/commit/0b754edfee120292d43148a92bf89d7756ad9929))
* add interactive kickoff skill and implementation-workflow rule ([9d1e28d](https://github.com/SebastianLuser/claude-code-arcane/commit/9d1e28de90746e52dd5acc7185cad914351476de))
* add Plan + Goal combined work mode to kickoff ([b880ae7](https://github.com/SebastianLuser/claude-code-arcane/commit/b880ae736ae9bc46be8b2db6e58b7aa4005eece5))
* add proactive update notifications on session start and CLI usage ([b5484cb](https://github.com/SebastianLuser/claude-code-arcane/commit/b5484cb63bd715ee2b34ace63c7bf149876666f9))
* add profile and agent removal support ([597bd1c](https://github.com/SebastianLuser/claude-code-arcane/commit/597bd1c8e13af171073240d717f8d58b368559af))
* add Python CLI for profile deployment (arcane install) ([a9d3580](https://github.com/SebastianLuser/claude-code-arcane/commit/a9d3580bc15be5e7880eec2c0914be6c8a814cdd))
* add test suite, CI pipeline, and regenerate skills catalog ([bbd5ab9](https://github.com/SebastianLuser/claude-code-arcane/commit/bbd5ab961812758c838adac80cb0cc2730852063))
* add vn-code rule to gamedev and remove duplicate visualnovel rules dir ([92b6e3a](https://github.com/SebastianLuser/claude-code-arcane/commit/92b6e3a5e81685cfc09e334b6cd45053f14dbf8b))
* add worktree support — shared installations and one-command creation ([267c5af](https://github.com/SebastianLuser/claude-code-arcane/commit/267c5afdc50dc5f89bba70e8f099a35a8d81d7af))
* **agents:** add 6 engineering specialists (go, node, react, rn, sql, postgres) ([cff2d5f](https://github.com/SebastianLuser/claude-code-arcane/commit/cff2d5ffa0b9076b4998ce7aec15b3b9ebd5fcf8))
* dual-stack adaptation — software + gamedev split ([ca5d253](https://github.com/SebastianLuser/claude-code-arcane/commit/ca5d2534be41893ec5997fbb98000440b1e77ee5))
* initial commit — 147 skills organized in 5 stacks ([2a19a40](https://github.com/SebastianLuser/claude-code-arcane/commit/2a19a406b5c1efc828869c02e79389bff3b3427c))
* profile-based selective deploy system ([4844d6a](https://github.com/SebastianLuser/claude-code-arcane/commit/4844d6a0adb0391b46612324f8ff3fb1dcbf69b3))
* **skills:** import create-ticket + run-migrations from global config ([f653ec3](https://github.com/SebastianLuser/claude-code-arcane/commit/f653ec3989f7118d75f83cb441725f4f3b1a92e8))
* wire 156 new skills into Arcane profile system and catalog ([8f72fdf](https://github.com/SebastianLuser/claude-code-arcane/commit/8f72fdf60850531575db2c53c18e4e044da903fe))


### BREAKING CHANGES

* Distribution changes from pip install to npx arcane.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>

# 1.0.0 (2026-06-03)


* feat!: migrate from Python CLI to npx arcane (TypeScript) ([9d35646](https://github.com/SebastianLuser/claude-code-arcane/commit/9d35646c1ccceac95de8e50ab70f89fc8942065c))


### Bug Fixes

* add frontmatter to arcane-* skills for lazy loading ([20ba1a6](https://github.com/SebastianLuser/claude-code-arcane/commit/20ba1a65f6f73a2ba2ce6d4357b93964335d1808))
* add type annotations to test files for strict typecheck ([a971bbd](https://github.com/SebastianLuser/claude-code-arcane/commit/a971bbda8ba7c0cc63ccd4b21bfb029a343bcc8d))
* correct directory-structure.md to show agents at repo root, not .claude/ ([0b9abfe](https://github.com/SebastianLuser/claude-code-arcane/commit/0b9abfe7128e292f3849b8e006b43e6159d62b6f))
* drop Node 18 from CI matrix — Vitest 4.x requires Node >=20 ([f87b655](https://github.com/SebastianLuser/claude-code-arcane/commit/f87b655b4aaed06fde31c5580147f20d5cbacfd2))
* relax currentBranch assertion and add timeout for git tests ([cfb2342](https://github.com/SebastianLuser/claude-code-arcane/commit/cfb23420d350ae6b9c4b7994d605da25e216e9e9))
* resolve Windows test flakiness and stderr warnings ([72d42c0](https://github.com/SebastianLuser/claude-code-arcane/commit/72d42c0adadbf5913599f411cf6ba3e93db927cc))
* **statusline:** convert MSYS paths to Windows paths for python resolution ([23493d9](https://github.com/SebastianLuser/claude-code-arcane/commit/23493d9121c5138b850202cabbd7023a53eea391))
* **statusline:** count accessible skills/agents (global + project), not source catalog ([e635bd7](https://github.com/SebastianLuser/claude-code-arcane/commit/e635bd7bf51162f0feec602d6df6161c8fbf4190))
* **statusline:** show ctx as tokens / limit (pct), keep pct consistent ([a3ea541](https://github.com/SebastianLuser/claude-code-arcane/commit/a3ea54147661302624e47179db710708ff88bffb))
* trigger first npm publish with NPM_TOKEN configured ([18e2b58](https://github.com/SebastianLuser/claude-code-arcane/commit/18e2b58c510a347ebf50095fbb1c66746255b1b9))
* UTF-8 encoding on Windows CLI, rewrite README in English ([41ebb47](https://github.com/SebastianLuser/claude-code-arcane/commit/41ebb47a5453245b483006449983bdc190e92cf5))


### Features

* add 156 audited skills across 16 categories with MiniMax lazy loading ([02848c9](https://github.com/SebastianLuser/claude-code-arcane/commit/02848c993e2317ac4e87d36d5bf07fb4720902ad))
* add 21 agents across 5 new divisions and wire into profile system ([d55a5dd](https://github.com/SebastianLuser/claude-code-arcane/commit/d55a5ddcbfc74c66fe062b279903104e7654c3fa))
* add agent count to statusline, change model icon ([4b03940](https://github.com/SebastianLuser/claude-code-arcane/commit/4b03940345271300f1384f521d0535c30857a2d3))
* add auto-release, smart update, and hybrid content distribution ([bd0b3bb](https://github.com/SebastianLuser/claude-code-arcane/commit/bd0b3bb70dca9936aaad4b117a92aacc7c5f3ec8))
* add global hooks command and harden all hook scripts ([0b754ed](https://github.com/SebastianLuser/claude-code-arcane/commit/0b754edfee120292d43148a92bf89d7756ad9929))
* add interactive kickoff skill and implementation-workflow rule ([9d1e28d](https://github.com/SebastianLuser/claude-code-arcane/commit/9d1e28de90746e52dd5acc7185cad914351476de))
* add Plan + Goal combined work mode to kickoff ([b880ae7](https://github.com/SebastianLuser/claude-code-arcane/commit/b880ae736ae9bc46be8b2db6e58b7aa4005eece5))
* add proactive update notifications on session start and CLI usage ([b5484cb](https://github.com/SebastianLuser/claude-code-arcane/commit/b5484cb63bd715ee2b34ace63c7bf149876666f9))
* add profile and agent removal support ([597bd1c](https://github.com/SebastianLuser/claude-code-arcane/commit/597bd1c8e13af171073240d717f8d58b368559af))
* add Python CLI for profile deployment (arcane install) ([a9d3580](https://github.com/SebastianLuser/claude-code-arcane/commit/a9d3580bc15be5e7880eec2c0914be6c8a814cdd))
* add test suite, CI pipeline, and regenerate skills catalog ([bbd5ab9](https://github.com/SebastianLuser/claude-code-arcane/commit/bbd5ab961812758c838adac80cb0cc2730852063))
* add vn-code rule to gamedev and remove duplicate visualnovel rules dir ([92b6e3a](https://github.com/SebastianLuser/claude-code-arcane/commit/92b6e3a5e81685cfc09e334b6cd45053f14dbf8b))
* add worktree support — shared installations and one-command creation ([267c5af](https://github.com/SebastianLuser/claude-code-arcane/commit/267c5afdc50dc5f89bba70e8f099a35a8d81d7af))
* **agents:** add 6 engineering specialists (go, node, react, rn, sql, postgres) ([cff2d5f](https://github.com/SebastianLuser/claude-code-arcane/commit/cff2d5ffa0b9076b4998ce7aec15b3b9ebd5fcf8))
* dual-stack adaptation — software + gamedev split ([ca5d253](https://github.com/SebastianLuser/claude-code-arcane/commit/ca5d2534be41893ec5997fbb98000440b1e77ee5))
* initial commit — 147 skills organized in 5 stacks ([2a19a40](https://github.com/SebastianLuser/claude-code-arcane/commit/2a19a406b5c1efc828869c02e79389bff3b3427c))
* profile-based selective deploy system ([4844d6a](https://github.com/SebastianLuser/claude-code-arcane/commit/4844d6a0adb0391b46612324f8ff3fb1dcbf69b3))
* **skills:** import create-ticket + run-migrations from global config ([f653ec3](https://github.com/SebastianLuser/claude-code-arcane/commit/f653ec3989f7118d75f83cb441725f4f3b1a92e8))
* wire 156 new skills into Arcane profile system and catalog ([8f72fdf](https://github.com/SebastianLuser/claude-code-arcane/commit/8f72fdf60850531575db2c53c18e4e044da903fe))


### BREAKING CHANGES

* Distribution changes from pip install to npx arcane.

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
