import { describe } from "@r_masseater/fu4-expression-checker/types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/types";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Runner } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Option, pipe } from "effect";

import { expecting } from "./checked.ts";
import type { ExprEnv } from "./env.ts";
import { checkOne } from "./one-expression.ts";
import { checkString, checkStrings } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.runs-on-section */
const RUNS_ON = "jobs.<job_id>.runs-on";

/** @hime5 fu4-actionlint-rules.expression.label-kinds */
const LABEL_KINDS = new Set<ExprType["kind"]>(["array", "string", "any"]);

const expectLabels =
  (text: Text) =>
  (type: ExprType): readonly Finding[] =>
    when(!LABEL_KINDS.has(type.kind), () => ({
      at: text,
      message: `type of expression at "runs-on" must be string or array but found type ${quote(describe(type))}`,
    }));

const checkLabels = (env: ExprEnv, runner: Runner): readonly Finding[] =>
  Option.match(Option.fromNullishOr(runner.labelsExpression), {
    onNone: () => checkStrings(env)(runner.labels, RUNS_ON),
    onSome: (expression) =>
      pipe(
        checkOne(env)(expression, 'runner label at "runs-on" section', RUNS_ON),
        expecting(expectLabels(expression)),
      ),
  });

export const checkRunner =
  (env: ExprEnv): Check<Runner> =>
  (runner) => [...checkLabels(env, runner), ...checkString(env)(runner.group, RUNS_ON)];
