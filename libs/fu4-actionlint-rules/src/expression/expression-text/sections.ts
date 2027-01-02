import { given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type {
  Concurrency,
  Container,
  Credentials,
  Defaults,
  Env,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, pipe, Predicate, Record as Rec } from "effect";

import type { ExprEnv, Key, Maybe } from "./env.ts";
import { checkBool, checkObjectExpr } from "./one-expression.ts";
import { checkString, checkStrings } from "./strings.ts";

export const checkEnv =
  (env: ExprEnv) =>
  (found: Maybe<Env>, key: Key): readonly Finding[] =>
    given(({ expression, vars }: Env) => {
      if (Predicate.isNotUndefined(expression)) {
        return checkObjectExpr(env)(expression, "env", key).findings;
      }
      return pipe(
        Rec.values(vars),
        Arr.flatMap(({ name, value }) => checkStrings(env)([name, value], key)),
      );
    })(found);

/** @hime5 fu4-actionlint-rules.expression.container-key */
type ContainerKey = "jobs.<job_id>.container" | "jobs.<job_id>.services.<service_id>";

const checkCredentials =
  (env: ExprEnv, key: ContainerKey): Check<Credentials> =>
  ({ expression, username, password }) => {
    const credentialsKey = `${key}.credentials` as const;
    if (Predicate.isNotUndefined(expression)) {
      return checkObjectExpr(env)(expression, "credentials", credentialsKey).findings;
    }
    return checkStrings(env)([username, password], credentialsKey);
  };

export const checkContainer =
  (env: ExprEnv) =>
  (found: Maybe<Container>, section: Key, key: ContainerKey): readonly Finding[] =>
    given((container: Container) => [
      ...given(checkCredentials(env, key))(container.credentials),
      ...checkEnv(env)(container.env, `${key}.env.<env_id>`),
      ...checkStrings(env)(
        [container.image, ...container.ports, ...container.volumes, container.options],
        section,
      ),
    ])(found);

export const checkConcurrency =
  (env: ExprEnv) =>
  (found: Maybe<Concurrency>, key: Key): readonly Finding[] =>
    given(({ group, cancelInProgress }: Concurrency) => [
      ...checkString(env)(group, key),
      ...checkBool(env)(cancelInProgress, key),
    ])(found);

export const checkDefaults =
  (env: ExprEnv) =>
  (found: Maybe<Defaults>, key: Key): readonly Finding[] =>
    given(({ run }: Defaults) =>
      given(({ shell, workingDirectory }: NonNullable<Defaults["run"]>) =>
        checkStrings(env)([shell, workingDirectory], key),
      )(run),
    )(found);
