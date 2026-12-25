import type { Effect, Option } from "effect";

import type { ScriptParser } from "#/audit-workflows/script.ts";
import type { Project } from "#/fu4.ts";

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
  readonly parseScript: ScriptParser;
}

/** @hime5 fu4-rules.audit.outside-context */
export interface OutsideContext extends AuditContext {
  readonly project: Project;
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

interface AuditOf<Context> {
  readonly ident: string;
  readonly desc: string;
  readonly workflow?: (workflow: WorkflowInput, context: Context) => Produced;
  readonly normalJob?: (job: NormalJob, context: Context) => Produced;
  readonly reusableJob?: (job: ReusableJob, context: Context) => Produced;
  readonly step?: (step: StepView, context: Context) => Produced;
  readonly action?: (action: ActionInput, context: Context) => Produced;
  readonly dockerAction?: (action: ActionInput, context: Context) => Produced;
  readonly compositeStep?: (step: StepView, context: Context) => Produced;
  readonly dependabot?: (dependabot: DependabotInput, context: Context) => Produced;
  readonly preCommitConfig?: (config: PreCommitConfigInput, context: Context) => Produced;
  readonly preCommitRepo?: (repo: RepoView, context: Context) => Produced;
  readonly preCommitHooks?: (hooks: PreCommitHooksInput, context: Context) => Produced;
  readonly raw?: (input: AuditInput, context: Context) => Produced;
}

/** @hime5 fu4-rules.audit.audit */
export interface Audit extends AuditOf<AuditContext> {
  readonly readsOtherFiles?: false;
}

/** @hime5 fu4-rules.audit.outside-audit */
export interface OutsideAudit extends AuditOf<OutsideContext> {
  readonly readsOtherFiles: true;
}

/** @hime5 fu4-rules.audit.any-audit */
export type AnyAudit = Audit | OutsideAudit;
