import type { Project } from "@r_masseater/fu4";
import type { Effect, Option } from "effect";

import type { ScriptParser } from "#/audit-workflows/script.ts";

import type { Config } from "./config-model.ts";
import type { FindingDraft } from "./finding-model.ts";
import type { GitHubClient } from "./github.ts";
import type {
  ActionInput,
  AuditInput,
  DependabotInput,
  NormalJob,
  PreCommitConfigInput,
  PreCommitHooksInput,
  ReusableJob,
  WorkflowInput,
} from "./input-model.ts";
import type { RepoModel } from "./pre-commit-model.ts";
import type { StepView } from "./step.ts";

/** @hime5 fu4-rules.audit.audit-context */
export interface AuditContext {
  readonly config: Config;
  readonly project: Project;
  readonly parseScript: ScriptParser;
  readonly github: Option.Option<GitHubClient>;
}

/** @hime5 fu4-rules.audit.drafts */
export type Drafts = readonly FindingDraft[];

/** @hime5 fu4-rules.audit.produced */
export type Produced = Drafts | Effect.Effect<Drafts>;

/** @hime5 fu4-rules.audit.repo-view */
export interface RepoView {
  readonly index: number;
  readonly model: RepoModel;
  readonly input: PreCommitConfigInput;
}

/** @hime5 fu4-rules.audit.audit */
export interface Audit {
  readonly ident: string;
  readonly desc: string;
  readonly workflow?: (workflow: WorkflowInput, context: AuditContext) => Produced;
  readonly normalJob?: (job: NormalJob, context: AuditContext) => Produced;
  readonly reusableJob?: (job: ReusableJob, context: AuditContext) => Produced;
  readonly step?: (step: StepView, context: AuditContext) => Produced;
  readonly action?: (action: ActionInput, context: AuditContext) => Produced;
  readonly dockerAction?: (action: ActionInput, context: AuditContext) => Produced;
  readonly compositeStep?: (step: StepView, context: AuditContext) => Produced;
  readonly dependabot?: (dependabot: DependabotInput, context: AuditContext) => Produced;
  readonly preCommitConfig?: (config: PreCommitConfigInput, context: AuditContext) => Produced;
  readonly preCommitRepo?: (repo: RepoView, context: AuditContext) => Produced;
  readonly preCommitHooks?: (hooks: PreCommitHooksInput, context: AuditContext) => Produced;
  readonly raw?: (input: AuditInput, context: AuditContext) => Produced;
}
