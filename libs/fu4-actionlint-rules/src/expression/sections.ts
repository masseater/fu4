import type { Concurrency, Container, Defaults, Env } from "@r_masseater/fu4-workflow-model/model";
import { Option, Record as Rec, pipe } from "effect";

import type { ExprEnv } from "./env.ts";
import type { Key } from "./scan.ts";
import { checkBool, checkObjectExpr, checkString, checkStrings } from "./strings.ts";
import type { Maybe } from "./strings.ts";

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

/** @hime5 fu4-actionlint-rules.expression.container-key */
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
