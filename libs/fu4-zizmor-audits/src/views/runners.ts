import {
  childOf,
  leafExpressions,
  matchesPattern,
} from "@r_masseater/fu4-expression-tree/contexts";
import type { ContextExpr, Spanned } from "@r_masseater/fu4-expression-tree/nodes";
import type { NormalJob } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { asBare, extracted, literalText, parseBare } from "#/expressions/index.ts";

import { isStaticExpansion } from "./expansion.ts";
import { matrixOf } from "./workflow.ts";

/** @hime5 fu4-zizmor-audits.views.runner */
export type Runner =
  | { readonly type: "self-hosted"; readonly runnerGroup: boolean }
  | { readonly type: "indeterminate"; readonly selfHostedEvidence: boolean };

/** @hime5 fu4-zizmor-audits.views.runner-policy */
export interface RunnerPolicy {
  readonly denyRunners: ReadonlySet<string>;
}

/** @hime5 fu4-zizmor-audits.views.scope */
interface Scope {
  readonly job: NormalJob;
  readonly policy: RunnerPolicy;
}

/** @hime5 fu4-zizmor-audits.views.expanded */
type Expanded = readonly [boolean, string];

const sameText =
  (left: string) =>
  (right: string): boolean =>
    Str.toLowerCase(left) === Str.toLowerCase(right);

const selfHosted = (runnerGroup: boolean): Runner => ({ type: "self-hosted", runnerGroup });

const deniedRunners =
  (scope: Scope) =>
  (label: string): readonly Runner[] => {
    if (pipe(Arr.fromIterable(scope.policy.denyRunners), Arr.some(sameText(label)))) {
      return [selfHosted(false)];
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

const indeterminate = (evidence: boolean): Runner => ({
  type: "indeterminate",
  selfHostedEvidence: evidence,
});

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
      return [selfHosted(false)];
    }
    if (pipe(statics, Arr.some(selfHostedEvidence(scope.policy)))) {
      return [indeterminate(true)];
    }
    return pipe(
      expanded,
      Arr.flatMap(([isStatic, value]) => {
        if (isStatic) {
          return deniedRunners(scope)(value);
        }
        return [indeterminate(false)];
      }),
    );
  };

const fromMatrix =
  (scope: Scope) =>
  (context: ContextExpr): readonly Runner[] =>
    Option.match(matrixOf(scope.job), {
      onNone: () => [indeterminate(false)],
      onSome: (matrix) =>
        pipe(
          matrix.expansions,
          Arr.filter((expansion) => matchesPattern(expansion.path)(context)),
          Arr.map((expansion): Expanded => [isStaticExpansion(expansion), expansion.value]),
          matrixRunners(scope),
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
    return [indeterminate(selfHostedEvidence(scope.policy)(leaf.origin.raw))];
  };

const opaqueRunner =
  (scope: Scope) =>
  (bare: string): Runner =>
    indeterminate(selfHostedEvidence(scope.policy)(bare));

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
    const scope: Scope = { job, policy };
    const { runsOn } = job.model;
    if (runsOn.type === "expr") {
      return expressionRunners(scope)(runsOn.raw);
    }
    const { value } = runsOn;
    if (value.type !== "target") {
      return Option.match(value.group, {
        onNone: () => [],
        onSome: () => [selfHosted(true)],
      });
    }
    if (pipe(value.labels, Arr.some(sameText("self-hosted")))) {
      return [selfHosted(false)];
    }
    return pipe(value.labels, Arr.flatMap(deniedRunners(scope)));
  };
