# DeepSeek models

DeepSeek is a model provider, not another coding agent. Keep using Claude Code or Codex CLI, install your profile as usual, and point the agent at DeepSeek's API. There is no `--agent deepseek`.

Model names and limits change. This page was checked against DeepSeek's own docs on 2026-12-23; when in doubt, theirs win.

Your prompts, code and tool output go to DeepSeek instead of Anthropic or OpenAI. Check that your project allows that.

## Claude Code

Install as for any project (`npx not-a-skill-issue install <profile>`), then set these in the shell you start `claude` from.

PowerShell:

```powershell
$env:ANTHROPIC_BASE_URL="https://api.deepseek.com/anthropic"
$env:ANTHROPIC_AUTH_TOKEN="<your DeepSeek API key>"
$env:ANTHROPIC_MODEL="deepseek-flash[1m]"
$env:ANTHROPIC_DEFAULT_OPUS_MODEL="deepseek-flash[1m]"
$env:ANTHROPIC_DEFAULT_SONNET_MODEL="deepseek-flash[1m]"
$env:ANTHROPIC_DEFAULT_HAIKU_MODEL="deepseek-flash"
$env:CLAUDE_CODE_SUBAGENT_MODEL="deepseek-flash"
$env:CLAUDE_CODE_EFFORT_LEVEL="max"
$env:CLAUDE_CODE_AUTO_COMPACT_WINDOW="786432"
claude
```

macOS and Linux:

```bash
export ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
export ANTHROPIC_AUTH_TOKEN="<your DeepSeek API key>"
export ANTHROPIC_MODEL="deepseek-flash[1m]"
export ANTHROPIC_DEFAULT_OPUS_MODEL="deepseek-flash[1m]"
export ANTHROPIC_DEFAULT_SONNET_MODEL="deepseek-flash[1m]"
export ANTHROPIC_DEFAULT_HAIKU_MODEL=deepseek-flash
export CLAUDE_CODE_SUBAGENT_MODEL=deepseek-flash
export CLAUDE_CODE_EFFORT_LEVEL=max
export CLAUDE_CODE_AUTO_COMPACT_WINDOW=786432
claude
```

Close that shell to go back to your Anthropic account. Do not put the key in the project's `.claude/settings.json`: that file is usually committed.

What to know:

- The shipped agents ask for `opus`, `sonnet` or `haiku`. `CLAUDE_CODE_SUBAGENT_MODEL` sends every subagent to one model.
- To use `deepseek-v4-pro` (more expensive) for the hardest work, set `ANTHROPIC_DEFAULT_OPUS_MODEL` to it.
- `deepseek-v4-pro` does not read images, so screenshot checks need `deepseek-flash`.

More: [DeepSeek's Claude Code guide](https://api-docs.deepseek.com/quick_start/agent_integrations/claude_code/) and [what their Anthropic-compatible API ignores](https://api-docs.deepseek.com/guides/anthropic_api).

## Codex CLI

Install with `--agent codex`, then add the provider to your user file `~/.codex/config.toml` (back it up first). `model` and `model_provider` go above the first `[table]`:

```toml
model = "deepseek-flash"
model_provider = "deepseek"

[model_providers.deepseek]
name = "deepseek"
base_url = "https://api.deepseek.com/"
wire_api = "responses"
env_key = "DEEPSEEK_API_KEY"
```

Then set `DEEPSEEK_API_KEY` in your shell and start `codex`. `env_key` keeps the key out of the file.

This is the minimum to connect. [DeepSeek's Codex guide](https://api-docs.deepseek.com/quick_start/agent_integrations/codex/) adds a model catalog (without it Codex does not know the model's context size) and web search; it stores the key in plain text in `config.toml`.
