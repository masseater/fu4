import type { ContextExpr } from "@r_masseater/fu4-expression-tree/model";
import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/env";
import type { ActionInput, AuditInput, NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import type { LoE } from "@r_masseater/fu4-zizmor-documents/literal-or-expression";
import type { RepositoryUses, Uses } from "@r_masseater/fu4-zizmor-documents/uses";
import type { StepModel } from "@r_masseater/fu4-zizmor-documents/workflow";
import type { Document } from "@r_masseater/fu4-zizmor-documents/yamlpath";
import { Option } from "effect";

import { keyOnly, withKeys } from "#/findings/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

/** @hime5 fu4-zizmor-audits.views.capability */
export type Capability = "arbitrary" | "structured" | "fixed";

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
  readonly location: SymbolicLocation;
}

/** @hime5 fu4-zizmor-audits.views.matrix-view */
export interface MatrixView {
  readonly location: SymbolicLocation;
  readonly expansions: readonly Expansion[];
  readonly indirectlyExpanded: Option.Option<SymbolicLocation>;
  readonly indirectInclusions: Option.Option<SymbolicLocation>;
  readonly indirectExclusions: Option.Option<SymbolicLocation>;
}

/** @hime5 fu4-zizmor-audits.views.step-view */
export interface StepView extends Pick<StepModel, "id" | "if" | "name"> {
  readonly kind: "workflow" | "composite";
  readonly input: AuditInput;
  readonly document: Document;
  readonly order: readonly number[];
  readonly env: LoE<ReadonlyMap<string, EnvValue>>;
  readonly body: StepBodyCommon;
  readonly location: SymbolicLocation;
  readonly locationWithGrip: SymbolicLocation;
  readonly matrix: Option.Option<MatrixView>;
  readonly envIsStatic: (context: ContextExpr) => boolean;
  readonly shell: () => Option.Option<readonly [string, SymbolicLocation]>;
  readonly getInput: (name: string) => Option.Option<Capability>;
  readonly job: Option.Option<NormalJob>;
  readonly action: Option.Option<ActionInput>;
  readonly index: number;
}

export const bodyOf = (body: StepBodyCommon): StepBodyCommon => {
  if (body.type === "uses") {
    return body;
  }
  return { type: "run", run: body.run };
};

/** @hime5 fu4-zizmor-audits.views.grippable */
interface Grippable {
  readonly name: Option.Option<string>;
  readonly id: Option.Option<string>;
  readonly body: { readonly type: StepBodyCommon["type"] };
}

const gripKey = ({ name, id, body }: Grippable): string => {
  if (Option.isSome(name)) {
    return "name";
  }
  if (Option.isSome(id)) {
    return "id";
  }
  return body.type;
};

export const withGrip =
  (step: Grippable) =>
  (location: SymbolicLocation): SymbolicLocation =>
    keyOnly(withKeys(gripKey(step))(location));
