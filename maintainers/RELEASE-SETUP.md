# Release Setup Guide

Not a Skill Issue uses **semantic-release** to publish to npm automatically on every push to `main`. This guide explains how to configure the secrets the pipeline needs.

## Release architecture

```
Push to main → GitHub Actions → build + test → semantic-release → npm publish + GitHub Release
```

semantic-release analyzes the commits (conventional commits) to determine the version:
- `fix:` → patch (1.0.0 → 1.0.1)
- `feat:` → minor (1.0.0 → 1.1.0)
- `BREAKING CHANGE:` → major (1.0.0 → 2.0.0)
- `chore:`, `docs:`, `test:`, `refactor:` → no release

## Prerequisites

- An account on [npmjs.com](https://www.npmjs.com) with access to the `not-a-skill-issue` package
- Admin access to the GitHub repository

## Step 1: Create an npm token

1. Go to **https://www.npmjs.com** and log in
2. Click the avatar (top right) → **Access Tokens**
3. Click **Generate New Token** → choose **Granular Access Token**
4. Configure:
   - **Token name:** `not-a-skill-issue-release`
   - **Expiration:** no expiration (or whichever you prefer)
   - **Packages and scopes:** select **Read and write**
   - **Select packages:** choose `not-a-skill-issue` (and `skill-issue` if you publish the alias, and `claude-code-arcane` for the bridge below)
5. Click **Generate Token**
6. **Copy the token** — it is shown only once

## Step 2: Add the secret on GitHub

1. Go to [Settings > Secrets > Actions](https://github.com/SebastianLuser/Claude-Code-Arcane/settings/secrets/actions)
2. Click **New repository secret**
3. Fill in:
   - **Name:** `NPM_TOKEN`
   - **Secret:** paste the token copied in the previous step
4. Click **Add secret**

> **Note:** `GITHUB_TOKEN` is provided automatically by GitHub Actions; there is no need to configure it.

## Step 3: Verify

1. Push to `main` with a `feat:` or `fix:` commit
2. Go to [Actions](https://github.com/SebastianLuser/Claude-Code-Arcane/actions) and verify that the **Release** workflow runs successfully
3. Verify on npm that the new version shows up: `npm view not-a-skill-issue version`
4. Verify that a [GitHub Release](https://github.com/SebastianLuser/Claude-Code-Arcane/releases) was created with an automatic changelog

## Configuration files

| File | Purpose |
|---------|-----------|
| `.releaserc.json` | semantic-release configuration (plugins, branches) |
| `.github/workflows/release.yml` | GitHub Actions workflow that runs semantic-release |
| `.github/workflows/ci.yml` | CI (build + test on Linux and Windows, typecheck, hook lint, Python specs); `release.yml` also runs it as a gate before publishing |

## Troubleshooting

### The workflow fails with "NPM_TOKEN is not set"
The secret is not configured. Follow Step 2.

### The workflow runs but does not publish
semantic-release only publishes when there are commits that justify a version bump. `chore:`, `docs:` and `test:` commits do not produce a release. Use `feat:` or `fix:`.

### Error "npm ERR! 403 Forbidden"
The token has no write permission on the package, or it expired. Regenerate it following Step 1.

### CHANGELOG.md is not updated
semantic-release commits the changelog automatically with `[skip ci]` to avoid a loop. If it does not show up, verify that the `@semantic-release/git` plugin is in `.releaserc.json`.

## Hybrid Distribution

Besides the automatic release, Not a Skill Issue supports hybrid distribution:

- **GitHub source:** `npx not-a-skill-issue install backend-typescript --source github` downloads content straight from the repo
- **Local cache:** downloaded content is cached in `~/.skill-issue/cache/`
- **Bundled fallback:** if GitHub is unavailable, it uses the content packaged in npm
- **Auto:** `--source auto` (default) tries GitHub → cache → bundled

Environment variable: `SKILL_ISSUE_SOURCE=bundled|github|auto`

## Smart Update

`skill-issue update` compares the installed content with the latest available version:

```bash
skill-issue update            # update content (three-way merge)
skill-issue update --dry-run  # show what would change without applying it
skill-issue update --force    # overwrite even locally modified files
```

The three-way merge detects:
- Upstream changes not touched locally → **updates**
- Locally customized files with no upstream changes → **preserves**
- Conflicts (both changed) → **backup + update + warn**

## The package before the rename

`claude-code-arcane` was this package's name. `maintainers/bridge/claude-code-arcane/` is its last release: it depends on `not-a-skill-issue` and its `arcane` bin runs the new CLI, so `npx claude-code-arcane` keeps working. Publish it by hand once `not-a-skill-issue` 5.0.0 is on npm, then mark the old versions:

```bash
cd maintainers/bridge/claude-code-arcane && npm publish
npm deprecate claude-code-arcane@"<5.0.0" "Moved to not-a-skill-issue: npx not-a-skill-issue"
```

The token needs write access to `claude-code-arcane` for this. `npm deprecate` can be undone; an unpublished version cannot, so never `npm unpublish` it.
