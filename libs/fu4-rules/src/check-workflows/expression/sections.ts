import { Array as Arr, Option, Record as Rec, Result, pipe } from "effect";

import { BOOL, assignable, describe, parse } from "#/expression/index.ts";
import type { ExprType } from "#/expression/index.ts";
import { quote } from "#/text/index.ts";
import { containsExpression, isExpressionAssigned } from "#/workflow/index.ts";
import type { Container, Env, Concurrency, Defaults } from "#/workflow/index.ts";
import type { Text } from "#/yaml/index.ts";
import type { Place } from "#/yamlpath/index.ts";

import type { ExprEnv } from "./env.ts";
import { checkNode, report } from "./scan.ts";
import type { Key } from "./scan.ts";
import { checkBool, checkObjectExpr, checkString, checkStrings } from "./strings.ts";
import type { Maybe } from "./strings.ts";

/** @hime5 fu4-rules.check-workflows-sections.close-braces */
const CLOSE = "}}";

/** @hime5 fu4-rules.check-workflows-sections.single-expression */
const SINGLE = 1;

/** @hime5 fu4-rules.check-workflows-sections.no-length */
const NONE = 0;

export const checkEnv =
  (env: ExprEnv) =>
  (found: Maybe<Env>, key: Key): void => {
    for (const vars of Option.toArray(Option.fromNullishOr(found))) {
      const expression = Option.fromNullishOr(vars.expression);
      if (Option.isSome(expression)) {
        checkObjectExpr(env)(expression.value, "env", key);
      } else {
        for (const each of Rec.values(vars.vars)) {
          checkString(env)(each.name, key);
          checkString(env)(each.value, key);
        }
      }
    }
  };

/** @hime5 fu4-rules.check-workflows-sections.container-key */
type ContainerKey = "jobs.<job_id>.container" | "jobs.<job_id>.services.<service_id>";

const checkCredentials = (env: ExprEnv, container: Container, key: ContainerKey): void => {
  for (const credentials of Option.toArray(Option.fromNullishOr(container.credentials))) {
    const credentialsKey = `${key}.credentials` as const;
    const expression = Option.fromNullishOr(credentials.expression);
    if (Option.isSome(expression)) {
      checkObjectExpr(env)(expression.value, "credentials", credentialsKey);
    } else {
      checkString(env)(credentials.username, credentialsKey);
      checkString(env)(credentials.password, credentialsKey);
    }
  }
};

export const checkContainer =
  (env: ExprEnv) =>
  (found: Maybe<Container>, section: Key, key: ContainerKey): void => {
    for (const container of Option.toArray(Option.fromNullishOr(found))) {
      checkString(env)(container.image, section);
      checkCredentials(env, container, key);
      checkEnv(env)(container.env, `${key}.env.<env_id>`);
      checkStrings(env)(container.ports, section);
      checkStrings(env)(container.volumes, section);
      checkString(env)(container.options, section);
    }
  };

export const checkConcurrency =
  (env: ExprEnv) =>
  (found: Maybe<Concurrency>, key: Key): void => {
    for (const concurrency of Option.toArray(Option.fromNullishOr(found))) {
      checkString(env)(concurrency.group, key);
      checkBool(env)(concurrency.cancelInProgress, key);
    }
  };

export const checkDefaults =
  (env: ExprEnv) =>
  (found: Maybe<Defaults>, key: Key): void => {
    const run = pipe(
      Option.fromNullishOr(found),
      Option.flatMap((defaults) => Option.fromNullishOr(defaults.run)),
    );
    for (const each of Option.toArray(run)) {
      checkString(env)(each.shell, key);
      checkString(env)(each.workingDirectory, key);
    }
  };

const embedded = (env: ExprEnv, text: Text, key: Key): Option.Option<ExprType> => {
  const typed = checkString(env)(text, key);
  return pipe(
    Arr.head(typed),
    Option.filter(() => typed.length === SINGLE && isExpressionAssigned(text.value)),
    Option.map((one) => one.type),
  );
};

const countedFromQuote = (env: ExprEnv, text: Text): ExprEnv => ({
  ...env,
  fail: ({ length = NONE, ...at }, message): void => {
    env.fail({ ...at, length: length + Number(text.quoted) }, message);
  },
});

const bare = (env: ExprEnv, text: Text, key: Key): Option.Option<ExprType> => {
  const counted = countedFromQuote(env, text);
  const at: Place = { line: text.line, column: text.column, within: text };
  const parsed = parse(`${text.value}${CLOSE}`).result;
  if (Result.isFailure(parsed)) {
    report(counted)(at)(parsed.failure);
    return Option.none();
  }
  return checkNode(counted)({ untrusted: false, key })(parsed.success, at);
};

const conditionOf = (env: ExprEnv, text: Text, key: Key): Option.Option<ExprType> => {
  if (containsExpression(text.value)) {
    return embedded(env, text, key);
  }
  return bare(env, text, key);
};

export const checkIf =
  (env: ExprEnv) =>
  (found: Maybe<Text>, key: Key): void => {
    for (const text of Option.toArray(Option.fromNullishOr(found))) {
      const condition = conditionOf(env, text, key);
      const wrong = pipe(
        condition,
        Option.filter((type) => !assignable(BOOL)(type)),
      );
      for (const type of Option.toArray(wrong)) {
        env.fail(
          text,
          `"if" condition should be type "bool" but got type ${quote(describe(type))}`,
        );
      }
    }
  };
