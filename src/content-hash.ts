import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { isBuildArtifact } from "./utils.js";
import { CLAUDE, regexLiteral } from "./targets/index.js";

export function hashFile(filePath: string): string {
  const content = fs.readFileSync(filePath);
  return createHash("sha256").update(content).digest("hex");
}

export function hashDirectory(dirPath: string): Record<string, string> {
  const hashes: Record<string, string> = {};
  walkDir(dirPath, dirPath, hashes);
  return hashes;
}

function walkDir(
  base: string,
  current: string,
  hashes: Record<string, string>,
): void {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    // Must match what copyDirSync skips, or the source and the install describe
    // different content and no update can ever settle.
    if (isBuildArtifact(entry.name)) continue;
    const fullPath = path.join(current, entry.name);
    const relPath = path.relative(base, fullPath).split(path.sep).join("/");
    if (entry.isDirectory()) {
      walkDir(base, fullPath, hashes);
    } else {
      hashes[relPath] = hashFile(fullPath);
    }
  }
}

export interface HashComparison {
  added: string[];
  removed: string[];
  changed: string[];
  unchanged: string[];
}

export function compareHashes(
  installed: Record<string, string>,
  source: Record<string, string>,
): HashComparison {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  const unchanged: string[] = [];

  for (const key of Object.keys(source)) {
    if (!(key in installed)) {
      added.push(key);
    } else if (installed[key] !== source[key]) {
      changed.push(key);
    } else {
      unchanged.push(key);
    }
  }

  for (const key of Object.keys(installed)) {
    if (!(key in source)) {
      removed.push(key);
    }
  }

  return { added, removed, changed, unchanged };
}

export interface ContentHashes {
  skills: Record<string, string>;
  rules: Record<string, string>;
  agents: Record<string, string>;
  hooks: Record<string, string>;
  /** One entry per file under docs/, keyed by its path relative to docs/. */
  docs: Record<string, string>;
}

export function computeContentHashes(claudeDir: string): ContentHashes {
  const hashes: ContentHashes = {
    skills: {},
    rules: {},
    agents: {},
    hooks: {},
    docs: {},
  };

  const skillsDir = path.join(claudeDir, "skills");
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      // `_`-prefixed directories are not skills - same convention listSkills() uses.
      // The installer writes templates/gamedev/ to skills/_templates/, which no profile
      // lists and computeSourceHashes() never sees, so hashing it made every update plan
      // read the gamedev templates as an orphaned skill and schedule their deletion.
      // syncUnhashedFiles() keeps them current instead, like statusline.sh.
      if (entry.name.startsWith("_")) continue;
      if (entry.isDirectory()) {
        const dirHash = hashDirectory(path.join(skillsDir, entry.name));
        const combined = createHash("sha256")
          .update(JSON.stringify(dirHash))
          .digest("hex");
        hashes.skills[entry.name] = combined;
      }
    }
  }

  const rulesDir = path.join(claudeDir, "rules");
  if (fs.existsSync(rulesDir)) {
    for (const entry of fs.readdirSync(rulesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        hashes.rules[entry.name] = hashFile(path.join(rulesDir, entry.name));
      }
    }
  }

  const agentsDir = path.join(claudeDir, "agents");
  if (fs.existsSync(agentsDir)) {
    for (const entry of fs.readdirSync(agentsDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const dirHash = hashDirectory(path.join(agentsDir, entry.name));
        const combined = createHash("sha256")
          .update(JSON.stringify(dirHash))
          .digest("hex");
        hashes.agents[entry.name] = combined;
      }
    }
  }

  const hooksDir = path.join(claudeDir, "hooks");
  if (fs.existsSync(hooksDir)) {
    for (const entry of fs.readdirSync(hooksDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) {
        hashes.hooks[entry.name] = hashFile(path.join(hooksDir, entry.name));
      }
    }
  }

  const docsDir = path.join(claudeDir, "docs");
  if (fs.existsSync(docsDir)) hashes.docs = hashDirectory(docsDir);

  return hashes;
}

export function computeSourceHashes(
  packageRoot: string,
  skills: string[],
  rules: string[],
  agents: string[],
): ContentHashes {
  const hashes: ContentHashes = {
    skills: {},
    rules: {},
    agents: {},
    hooks: {},
    docs: {},
  };

  for (const skill of skills) {
    const skillDir = path.join(packageRoot, "skills", skill);
    if (fs.existsSync(skillDir)) {
      const dirHash = hashDirectory(skillDir);
      const combined = createHash("sha256")
        .update(JSON.stringify(dirHash))
        .digest("hex");
      hashes.skills[skill] = combined;
    }
  }

  for (const rule of rules) {
    const ruleName = rule.endsWith(".md") ? rule : `${rule}.md`;
    const rulePath = path.join(packageRoot, "rules", ruleName);
    if (fs.existsSync(rulePath)) {
      hashes.rules[ruleName] = hashFile(rulePath);
    } else {
      const gamedevPath = path.join(packageRoot, "rules", "gamedev", ruleName);
      if (fs.existsSync(gamedevPath)) {
        hashes.rules[ruleName] = hashFile(gamedevPath);
      }
    }
  }

  for (const agent of agents) {
    const agentDir = path.join(packageRoot, "agents", agent);
    if (fs.existsSync(agentDir)) {
      const dirHash = hashDirectory(agentDir);
      const combined = createHash("sha256")
        .update(JSON.stringify(dirHash))
        .digest("hex");
      hashes.agents[agent] = combined;
    }
  }

  const hooksDir = path.join(packageRoot, "hooks");
  if (fs.existsSync(hooksDir)) {
    for (const entry of fs.readdirSync(hooksDir, { withFileTypes: true })) {
      // statusline.sh ships in hooks/ but installs to .claude/statusline.sh, which is
      // where settings.json points. Hashing it as a hook made the update plan see a hook
      // missing from .claude/hooks/ and "restore" it there — a file nothing ever reads,
      // while the real one drifted. Excluding it here also lets the plan remove the stray
      // copies earlier versions left behind. syncUnhashedFiles() owns the real one.
      if (entry.name === "statusline.sh") continue;
      if (!entry.isDirectory()) {
        hashes.hooks[entry.name] = hashFile(path.join(hooksDir, entry.name));
      }
    }
  }

  for (const doc of referencedDocs(packageRoot, skills, rules, agents)) {
    hashes.docs[doc] = hashFile(path.join(packageRoot, "docs", doc));
  }

  return hashes;
}

const DOC_REF = new RegExp(`${regexLiteral(CLAUDE.configDir)}/docs/([\\w./-]+\\.(?:md|ya?ml|json))`, "g");
const TEXT_FILE = /\.(md|sh|py|json|ya?ml|txt)$/;

function textFiles(p: string): string[] {
  if (!fs.existsSync(p)) return [];
  if (!fs.statSync(p).isDirectory()) return [p];
  return Object.keys(hashDirectory(p)).map((rel) => path.join(p, rel));
}

/**
 * The files under docs/ an install ships, relative to docs/: those its skills,
 * agents, rules, hooks or output styles name as `.claude/docs/<path>`, and what
 * those docs name in turn. Copying docs/ wholesale put ~30 files nothing reads
 * into every project, a job-hunt one included.
 */
export function referencedDocs(
  packageRoot: string,
  skills: string[],
  rules: string[],
  agents: string[],
): string[] {
  const sources = [
    ...skills.map((s) => path.join(packageRoot, "skills", s)),
    ...rules.flatMap((r) => {
      const name = r.endsWith(".md") ? r : `${r}.md`;
      return [path.join(packageRoot, "rules", name), path.join(packageRoot, "rules", "gamedev", name)];
    }),
    ...agents.flatMap((a) => [path.join(packageRoot, "agents", a), path.join(packageRoot, "agents", `${a}.md`)]),
    path.join(packageRoot, "hooks"),
    path.join(packageRoot, "output-styles"),
  ];
  const docsDir = path.join(packageRoot, "docs");
  const found = new Set<string>();
  const queue = sources.flatMap(textFiles);
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (!TEXT_FILE.test(file)) continue;
    for (const [, doc] of fs.readFileSync(file, "utf-8").matchAll(DOC_REF)) {
      if (found.has(doc) || !fs.existsSync(path.join(docsDir, doc))) continue;
      found.add(doc);
      queue.push(path.join(docsDir, doc));
    }
  }
  return [...found].sort();
}
