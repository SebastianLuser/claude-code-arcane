import path from "node:path";

/** Where a coding agent keeps its configuration, and how its hooks find the project. */
export interface AgentTarget {
  id: string;
  /** Config folder, relative to a project or to the home directory. */
  configDir: string;
  /** Project instructions file the agent reads at the project root. */
  instructionsFile: string;
  /** Environment variable the agent sets to the project directory when it runs a hook; empty when it sets none. */
  projectDirVar: string;
}

export const CLAUDE: AgentTarget = {
  id: "claude",
  configDir: ".claude",
  instructionsFile: "CLAUDE.md",
  projectDirVar: "CLAUDE_PROJECT_DIR",
};

export const CODEX: AgentTarget = {
  id: "codex",
  configDir: ".codex",
  instructionsFile: "AGENTS.md",
  projectDirVar: "",
};

export const ANTIGRAVITY: AgentTarget = {
  id: "antigravity",
  configDir: ".agents",
  instructionsFile: "AGENTS.md",
  projectDirVar: "",
};

export const AGENTS: Readonly<Record<string, AgentTarget>> = { claude: CLAUDE, codex: CODEX, antigravity: ANTIGRAVITY };

/** The agent's config folder inside `base`: a project, a worktree or a home directory. */
export function configDir(base: string, agent: AgentTarget = CLAUDE): string {
  return path.join(base, agent.configDir);
}

/** `text` as a literal inside a RegExp source. */
export function regexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
