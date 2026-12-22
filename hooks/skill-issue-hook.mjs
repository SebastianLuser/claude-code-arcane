#!/usr/bin/env node
import { main } from "./arcane-hook.mjs";

export * from "./arcane-hook.mjs";

if (process.argv[1] && process.argv[1].endsWith("skill-issue-hook.mjs")) {
  main().catch(() => {
    process.exitCode = 0;
  });
}
