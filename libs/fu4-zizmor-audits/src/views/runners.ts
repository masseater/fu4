import {
  childOf,
  leafExpressions,
  matchesPattern,
} from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr, Literal, Spanned } from "@r_masseater/fu4-expression-tree/model";
import type { NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Match, Option, String as Str, pipe } from "effect";

import { asBare, extracted, parseBare } from "#/expressions/index.ts";
import type { SymbolicLocation } from "#/findings/index.ts";

import { isStaticExpansion } from "./matrix.ts";
import { jobLocation, matrixOf } from "./workflow.ts";

/** @hime5 fu4-zizmor-audits.views.runner */
export type Runner =
  | {
      readonly type: "self-hosted";
      readonly location: SymbolicLocation;
      readonly runnerGroup: boolean;
      readonly fromMatrix: boolean;
    }
  | {
      readonly type: "indeterminate";
      readonly location: SymbolicLocation;
      readonly selfHostedEvidence: boolean;
      readonly fromMatrix: boolean;
    };

/** @hime5 fu4-zizmor-audits.views.runner-policy */
export interface RunnerPolicy {
  readonly denyRunners: ReadonlySet<string>;
}

/** @hime5 fu4-zizmor-audits.views.scope */
interface Scope {
  readonly job: NormalJob;
  readonly policy: RunnerPolicy;
  readonly fromMatrix: boolean;
}

/** @hime5 fu4-zizmor-audits.views.expanded */
type Expanded = readonly [boolean, string];

const sameText =
  (left: string) =>
  (right: string): boolean =>
    Str.toLowerCase(left) === Str.toLowerCase(right);

const selfHosted =
  (runnerGroup: boolean) =>
  ({ job, fromMatrix }: Scope): Runner => ({
    type: "self-hosted",
    location: jobLocation(job),
    runnerGroup,
    fromMatrix,
  });

const deniedRunners =
  (scope: Scope) =>
  (label: string): readonly Runner[] => {
    if (pipe(Arr.fromIterable(scope.policy.denyRunners), Arr.some(sameText(label)))) {
      return [selfHosted(false)(scope)];
    }
    return [];
  };

const selfHostedEvidence =
  (policy: RunnerPolicy) =>
  (input: string): boolean =>
    Str.includes("self-hosted")(Str.toLowerCase(input)) ||
    pipe(
      Arr.fromIterable(policy.denyRunners),
      Arr.some((runner) => Str.includes(runner)(input)),
    );

const indeterminate =
  ({ job, fromMatrix }: Scope) =>
  (evidence: boolean): Runner => ({
    type: "indeterminate",
    location: jobLocation(job),
    selfHostedEvidence: evidence,
    fromMatrix,
  });

const literalText: (literal: Literal) => string = Match.type<Literal>().pipe(
  Match.discriminatorsExhaustive("kind")({
    string: (literal) => literal.value,
    null: () => "null",
    number: (literal) => String(literal.value),
    boolean: (literal) => String(literal.value),
  }),
);

const isMatrix = childOf("matrix");

const matrixRunners =
  (scope: Scope) =>
  (expanded: readonly Expanded[]): readonly Runner[] => {
    const statics = pipe(
      expanded,
      Arr.filter(([isStatic]) => isStatic),
      Arr.map(([, value]) => value),
    );
    if (pipe(statics, Arr.some(sameText("self-hosted")))) {
      return [selfHosted(false)(scope)];
    }
    if (pipe(statics, Arr.some(selfHostedEvidence(scope.policy)))) {
      return [indeterminate(scope)(true)];
    }
    return pipe(
      expanded,
      Arr.flatMap(([isStatic, value]) => {
        if (isStatic) {
          return deniedRunners(scope)(value);
        }
        return [indeterminate(scope)(false)];
      }),
    );
  };

const fromMatrix =
  (scope: Scope) =>
  (context: ContextExpr): readonly Runner[] =>
    Option.match(matrixOf(scope.job), {
      onNone: () => [indeterminate({ ...scope, fromMatrix: false })(false)],
      onSome: (matrix) =>
        pipe(
          matrix.expansions,
          Arr.filter((expansion) => matchesPattern(expansion.path)(context)),
          Arr.map((expansion): Expanded => [isStaticExpansion(expansion), expansion.value]),
          matrixRunners({ ...scope, fromMatrix: true }),
        ),
    });

const expand =
  (scope: Scope) =>
  (leaf: Spanned): readonly Runner[] => {
    const { expr } = leaf;
    if (expr.type === "literal") {
      return deniedRunners(scope)(literalText(expr.literal));
    }
    if (expr.type === "context" && isMatrix(expr)) {
      return fromMatrix(scope)(expr);
    }
    return [indeterminate(scope)(selfHostedEvidence(scope.policy)(leaf.origin.raw))];
  };

const opaqueRunner =
  (scope: Scope) =>
  (bare: string): Runner => {
    const evidence = selfHostedEvidence(scope.policy)(bare);
    return indeterminate(scope)(evidence);
  };

const expressionRunners =
  (scope: Scope) =>
  (raw: string): readonly Runner[] =>
    Option.match(parseBare(raw), {
      onNone: () => [opaqueRunner(scope)(asBare(extracted(raw)))],
      onSome: (parsed) => pipe(leafExpressions(parsed), Arr.flatMap(expand(scope))),
    });

export const runnersOf =
  (job: NormalJob) =>
  (policy: RunnerPolicy): readonly Runner[] => {
    const scope: Scope = { job, policy, fromMatrix: false };
    const { runsOn } = job.model;
    if (runsOn.type === "expr") {
      return expressionRunners(scope)(runsOn.raw);
    }
    const { value } = runsOn;
    if (value.type !== "target") {
      return Option.match(value.group, {
        onNone: () => [],
        onSome: () => [selfHosted(true)(scope)],
      });
    }
    if (pipe(value.labels, Arr.some(sameText("self-hosted")))) {
      return [selfHosted(false)(scope)];
    }
    return pipe(value.labels, Arr.flatMap(deniedRunners(scope)));
  };
