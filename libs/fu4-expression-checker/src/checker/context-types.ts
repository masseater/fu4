import { Option, Record as Rec, pipe } from "effect";

import { STRING_EXPR, isStrict, mapOf, merge, objectOf, strict } from "#/value-types/index.ts";
import type { ExprType, ObjectType } from "#/value-types/index.ts";

import { documented } from "./contexts.ts";

/** @hime5 fu4-expression-checker.checker.vars */
export type Vars = Readonly<Record<string, ExprType>>;

/** @hime5 fu4-expression-checker.checker.vars-update */
type Update = (vars: Vars) => Vars;

/** @hime5 fu4-expression-checker.checker.context-types */
export interface ContextTypes {
  readonly matrix: Option.Option<ObjectType>;
  readonly steps: Option.Option<ObjectType>;
  readonly needs: Option.Option<ObjectType>;
  readonly jobs: Option.Option<ObjectType>;
  readonly secrets: Option.Option<ObjectType>;
  readonly inputs: Option.Option<ObjectType>;
  readonly dispatchInputs: Option.Option<ObjectType>;
}

/** @hime5 fu4-expression-checker.checker.globals */
const GLOBALS: Vars = {
  github: documented("github"),
  job: documented("job"),
  runner: documented("runner"),
  strategy: documented("strategy"),
  env: mapOf(STRING_EXPR),
  secrets: mapOf(STRING_EXPR),
  vars: mapOf(STRING_EXPR),
  steps: strict(),
  matrix: strict(),
  needs: strict(),
  inputs: strict(),
};

/** @hime5 fu4-expression-checker.checker.default-secrets */
const DEFAULT_SECRETS: Readonly<Record<string, ExprType>> = {
  github_token: STRING_EXPR,
  actions_step_debug: STRING_EXPR,
  actions_runner_debug: STRING_EXPR,
};

const mergedInputs = (current: Option.Option<ExprType>, type: ObjectType): ExprType =>
  pipe(
    current,
    Option.filter(
      (found) => found.kind === "object" && !(Rec.isEmptyRecord(found.props) && isStrict(found)),
    ),
    Option.match({ onNone: () => type, onSome: (found) => merge(found)(type) }),
  );

const withEventInputs = (github: ExprType, type: ObjectType): ExprType => {
  if (github.kind !== "object") {
    return github;
  }
  const event = Rec.get(github.props, "event");
  if (Option.isNone(event) || event.value.kind !== "object") {
    return github;
  }
  const inputs = strict(
    pipe(
      type.props,
      Rec.map(() => STRING_EXPR),
    ),
  );
  const updated = objectOf({ ...event.value.props, inputs })(event.value.mapped);
  return objectOf({ ...github.props, event: updated })(github.mapped);
};

const withContext =
  (name: string) =>
  (type: ExprType): Update =>
  (vars) => ({ ...vars, [name]: type });

const withSecrets = ({ props }: ObjectType): Update =>
  withContext("secrets")(strict({ ...DEFAULT_SECRETS, ...props }));

const withInputs =
  (type: ObjectType): Update =>
  (vars) =>
    withContext("inputs")(mergedInputs(Rec.get(vars, "inputs"), type))(vars);

const withDispatchInputs =
  (type: ObjectType): Update =>
  (vars) =>
    pipe(
      withInputs(type)(vars),
      Rec.map((found, name) => {
        if (name === "github") {
          return withEventInputs(found, type);
        }
        return found;
      }),
    );

const ifGiven =
  (update: (type: ObjectType) => Update) =>
  (type: Option.Option<ObjectType>): Update =>
  (vars) =>
    Option.match(type, { onNone: () => vars, onSome: (given) => update(given)(vars) });

export const varsFor = (types: ContextTypes): Vars =>
  pipe(
    GLOBALS,
    ifGiven(withContext("matrix"))(types.matrix),
    ifGiven(withContext("steps"))(types.steps),
    ifGiven(withContext("needs"))(types.needs),
    ifGiven(withContext("jobs"))(types.jobs),
    ifGiven(withSecrets)(types.secrets),
    ifGiven(withInputs)(types.inputs),
    ifGiven(withDispatchInputs)(types.dispatchInputs),
  );
