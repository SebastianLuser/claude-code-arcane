export interface ProfileDefinition {
  name: string;
  /** Set on a bridge file kept under an old name: the profile it mirrors. */
  renamed_to?: string;
  description: string;
  category: string;
  skills: string[];
  rules: {
    universal: string[];
    gamedev: string[];
  };
  agents: string[];
  hooks: string[];
  output_styles: string[];
  permissions: {
    allow: string[];
    deny: string[];
  };
  /** Workflow profiles this one brings in: `mergeProfiles()` loads them too. */
  workflows: string[];
  /** A workflow profile's starting point, e.g. `/kickoff`. */
  entry?: string;
  /** The loops inside a workflow, described for people; nothing executes this. */
  loops: WorkflowLoop[];
}

export interface WorkflowLoop {
  name: string;
  until: string;
  limit: string;
}

export interface MergedProfile {
  loaded: string[];
  skills: string[];
  rules: { universal: string[]; gamedev: string[] };
  agents: string[];
  hooks: string[];
  output_styles: string[];
  permissions: { allow: string[]; deny: string[] };
}

export interface SkillIssueManifest {
  arcane_version: string;
  cli: "npm";
  profile_command: string;
  profiles: string[];
  installed_at: string;
  total_skills: number;
  total_rules: number;
  installed_skills: string[];
  installed_rules: string[];
  installed_agents: string[];
  source: string;
  worktree?: {
    is_worktree: boolean;
    main_worktree: string;
    shared_dirs: string[];
  };
  content_hashes?: {
    skills: Record<string, string>;
    rules: Record<string, string>;
    agents: Record<string, string>;
    hooks: Record<string, string>;
    /** Absent in manifests written before docs were tracked. */
    docs?: Record<string, string>;
  };
  updated_at?: string;
  source_version?: string;
  /** The version this install was on before it last changed version. */
  previous_source_version?: string;
  source_type?: "bundled" | "github" | "cache";
  /** The coding agent this install is for; absent for Claude Code. */
  agent?: string;
}

export interface InstallerOptions {
  target: string;
  dryRun: boolean;
  force: boolean;
  shareFrom?: string;
  contentRoot?: string;
  /** What `getVersion()` of the content source said; defaults to the CLI's version. */
  sourceVersion?: string;
  sourceType?: "bundled" | "github" | "cache";
}

export interface WorktreeInfo {
  isWorktree: boolean;
  /** The checkout's root, even when the command ran in a subdirectory. */
  toplevel: string;
  mainWorktreePath: string;
}
