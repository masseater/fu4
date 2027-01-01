import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { GitHubClient } from "@r_masseater/fu4-github-client/model";
import type { Project } from "@r_masseater/fu4-rule-kit/engine";
import type {
  ActionInput,
  AuditInput,
  DependabotInput,
  NormalJob,
  PreCommitConfigInput,
  PreCommitHooksInput,
  ReusableJob,
  WorkflowInput,
} from "@r_masseater/fu4-zizmor-documents/input";
import type { Option } from "effect";

import type { ZizmorSettings } from "#/config/index.ts";
import type { FindingDraft } from "#/findings/index.ts";
import type { ScriptParser } from "#/scripts/index.ts";
import type { RepoView, StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.auditing.audit-context */
export interface AuditContext extends Pick<ZizmorSettings, "config"> {
  readonly parseScript: ScriptParser;
}

/** @hime5 fu4-zizmor-audits.auditing.outside-context */
export interface OutsideContext extends AuditContext {
  readonly project: Project;
  readonly github: Option.Option<GitHubEffect<GitHubClient>>;
}

/** @hime5 fu4-zizmor-audits.auditing.drafts */
export type Drafts = readonly FindingDraft[];

/** @hime5 fu4-zizmor-audits.auditing.produced */
export type Produced = Drafts | GitHubEffect<Drafts>;

interface AuditOf<Context> {
  readonly ident: string;
  readonly desc: string;
  readonly needs?: (settings: ZizmorSettings) => Option.Option<string>;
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

/** @hime5 fu4-zizmor-audits.auditing.audit */
export interface Audit extends AuditOf<AuditContext> {
  readonly readsOtherFiles?: false;
}

/** @hime5 fu4-zizmor-audits.auditing.outside-audit */
export interface OutsideAudit extends AuditOf<OutsideContext> {
  readonly readsOtherFiles: true;
}

/** @hime5 fu4-zizmor-audits.auditing.any-audit */
export type AnyAudit = Audit | OutsideAudit;
