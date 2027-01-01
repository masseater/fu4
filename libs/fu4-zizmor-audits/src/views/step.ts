import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/env";
import type { AuditInput, NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import type { LoE } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import type { RepositoryUses, Uses } from "@r_masseater/fu4-zizmor-documents/uses";
import type { StepModel } from "@r_masseater/fu4-zizmor-documents/workflow";
import type { Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import type { Option } from "effect";

import type { SymbolicLocation } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.views.step-body-common */
export type StepBodyCommon =
  | {
      readonly type: "uses";
      readonly uses: Uses;
      readonly with: LoE<ReadonlyMap<string, EnvValue>>;
    }
  | { readonly type: "run"; readonly run: string };

/** @hime5 fu4-zizmor-audits.views.repository-body */
export interface RepositoryBody {
  readonly type: "uses";
  readonly uses: RepositoryUses;
  readonly with: LoE<ReadonlyMap<string, EnvValue>>;
}

export const isRepositoryBody = (body: StepBodyCommon): body is RepositoryBody =>
  body.type === "uses" && body.uses.type === "repository";

/** @hime5 fu4-zizmor-audits.views.expansion */
export interface Expansion {
  readonly path: string;
  readonly value: string;
}

/** @hime5 fu4-zizmor-audits.views.matrix-view */
export interface MatrixView {
  readonly expansions: readonly Expansion[];
  readonly indirectlyExpanded: boolean;
  readonly indirectInclusions: boolean;
}

/** @hime5 fu4-zizmor-audits.views.step-view */
export interface StepView extends Pick<StepModel, "if"> {
  readonly input: AuditInput;
  readonly document: Document;
  readonly order: readonly number[];
  readonly env: LoE<ReadonlyMap<string, EnvValue>>;
  readonly body: StepBodyCommon;
  readonly location: SymbolicLocation;
  readonly matrix: Option.Option<MatrixView>;
  readonly shell: () => Option.Option<readonly [string, SymbolicLocation]>;
  readonly job: Option.Option<NormalJob>;
}

export const bodyOf = (body: StepBodyCommon): StepBodyCommon => {
  if (body.type === "uses") {
    return body;
  }
  return { type: "run", run: body.run };
};
