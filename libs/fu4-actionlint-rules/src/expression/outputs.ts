import { STRING, loose, mapOf, strict } from "@r_masseater/fu4-expression-checker/types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/types";
import type { Lookup } from "@r_masseater/fu4-github-client/model";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import type { Job, Workflow } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { Array as Arr, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import type { ExprEnv } from "./env.ts";

/** @hime5 fu4-actionlint-rules.expression.github-script-uses */
export const GITHUB_SCRIPT = "actions/github-script@";

const stringMap = (): ObjectType => mapOf(STRING);

const stringEntry = (name: string): readonly [string, typeof STRING] => [name, STRING];

const stringProps = (names: readonly string[]): ObjectType => {
  const entries = pipe(names, Arr.map(stringEntry));
  return strict(Rec.fromEntries(entries));
};

const actionOutputs = (metadata: ActionMetadata): ObjectType => {
  if (metadata.skipOutputs) {
    return loose();
  }
  return stringProps(pipe(Rec.keys(metadata.outputs), Arr.map(Str.toLowerCase)));
};

const declaredOutputs =
  <Metadata>(env: ExprEnv, callees: Lookup<Result.Result<Metadata, string>>) =>
  (typeOf: (metadata: Metadata) => ObjectType) =>
  (uses: Text): ObjectType =>
    Option.match(callees(uses.value), {
      onNone: stringMap,
      onSome: (found) =>
        Result.match(found, {
          onFailure: (message) => {
            env.fail(uses, message);
            return stringMap();
          },
          onSuccess: typeOf,
        }),
    });

export const actionOutputsOf =
  (env: ExprEnv) =>
  (uses: Option.Option<Text>): ObjectType =>
    Option.match(uses, {
      onNone: stringMap,
      onSome: (text) => {
        if (Str.startsWith(GITHUB_SCRIPT)(text.value)) {
          return loose();
        }
        return declaredOutputs(env, env.callees.action)(actionOutputs)(text);
      },
    });

/** @hime5 fu4-actionlint-rules.expression.job-info */
export type JobInfo =
  | { readonly type: "steps"; readonly outputs: readonly string[] }
  | { readonly type: "call"; readonly uses: Option.Option<Text> };

export const jobInfos = (workflow: Workflow): Readonly<Record<string, JobInfo>> =>
  pipe(
    workflow.jobs ?? {},
    Rec.map((job): JobInfo =>
      Option.match(Option.fromNullishOr(job.workflowCall), {
        onNone: () => ({ type: "steps", outputs: Rec.keys(job.outputs) }),
        onSome: (call) => ({ type: "call", uses: Option.fromNullishOr(call.uses) }),
      }),
    ),
  );

const outputsOf = (env: ExprEnv, info: JobInfo): ObjectType => {
  if (info.type === "steps") {
    return stringProps(info.outputs);
  }
  return Option.match(info.uses, {
    onNone: stringMap,
    onSome: declaredOutputs(
      env,
      env.callees.workflow,
    )(({ outputs }) => stringProps(Rec.keys(outputs))),
  });
};

export const needsType =
  (env: ExprEnv) =>
  (job: Job, infos: Readonly<Record<string, JobInfo>>): ObjectType => {
    let props: Readonly<Record<string, ObjectType>> = {};
    for (const need of job.needs) {
      const id = Str.toLowerCase(need.value);
      const info = Rec.get(infos, id);
      if (id !== job.id.value && !Rec.has(props, id) && Option.isSome(info)) {
        const outputs = outputsOf(env, info.value);
        props = Rec.set(props, id, strict({ outputs, result: STRING }));
      }
    }
    return strict(props);
  };
