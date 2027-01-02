import { check } from "@r_masseater/fu4-expression-checker/checker";
import { parse } from "@r_masseater/fu4-expression-checker/syntax";
import type { Expr, ExprError } from "@r_masseater/fu4-expression-checker/syntax";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Result } from "effect";

import { mapChecked } from "./checked.ts";
import type { Checked } from "./checked.ts";
import type { ExprEnv, Key } from "./env.ts";
import type { Start } from "./locate.ts";

/** @hime5 fu4-actionlint-rules.expression.site */
export interface Site {
  readonly untrusted: boolean;
  readonly key: Key;
}

const findingOf =
  (env: ExprEnv, start: Start) =>
  (error: ExprError): Finding => ({ at: env.locate(start)(error), message: error.message });

const checkNode =
  (env: ExprEnv, { key, untrusted }: Site) =>
  (expr: Expr, start: Start): Checked<Option.Option<ExprType>> => {
    const { type, errors } = check({
      key: Option.liftPredicate(key, (each) => each !== ""),
      untrusted,
      configVars: env.configVars,
      types: env.types(),
    })(expr);
    return {
      value: Option.liftPredicate(type, () => Arr.isReadonlyArrayEmpty(errors)),
      findings: pipe(errors, Arr.map(findingOf(env, start))),
    };
  };

/** @hime5 fu4-actionlint-rules.expression.semantics */
export interface Semantics {
  readonly type: Option.Option<ExprType>;
  readonly offset: number;
}

export const checkSource =
  (env: ExprEnv) =>
  (site: Site) =>
  (source: string, start: Start): Checked<Semantics> => {
    const { result, offset } = parse(source);
    return Result.match(result, {
      onFailure: (error) => ({
        value: { type: Option.none(), offset },
        findings: [findingOf(env, start)(error)],
      }),
      onSuccess: (expr) =>
        pipe(
          checkNode(env, site)(expr, start),
          mapChecked((type) => ({ type, offset })),
        ),
    });
  };
