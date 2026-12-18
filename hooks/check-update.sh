#!/bin/bash
# Hook: check-update.sh — SessionStart
# Lightweight update check against GitHub, cached for 4 hours: see check-update.mjs.
# session-start.sh sources this file to save a process, so it returns instead of exiting.
command -v node >/dev/null 2>&1 || { return 0 2>/dev/null || exit 0; }

# `skill-issue` is the bin name, so it only exists on PATH after `npm i -g`. The
# README installs with npx, so most projects running this hook have no `skill-issue`
# to run: printing it hands them "'skill-issue' is not recognized" instead of an
# update. Unlike the CLI, a hook can test the real thing rather than infer it.
if command -v skill-issue &>/dev/null; then
  SKILL_ISSUE_CMD="skill-issue"
else
  SKILL_ISSUE_CMD="npx not-a-skill-issue"
fi

# Parameter expansion and not $(dirname ...): every subshell is a process on Windows.
CHECK_UPDATE_DIR=.
CHECK_UPDATE_SELF=${BASH_SOURCE[0]//\\//}
[[ $CHECK_UPDATE_SELF == */* ]] && CHECK_UPDATE_DIR=${CHECK_UPDATE_SELF%/*}
node "$CHECK_UPDATE_DIR/check-update.mjs" "$SKILL_ISSUE_CMD" 2>/dev/null
return 0 2>/dev/null || exit 0
