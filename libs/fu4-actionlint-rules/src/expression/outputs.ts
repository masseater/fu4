import { loose, mapOf, strict, STRING_EXPR } from "@r_masseater/fu4-expression-checker/value-types";
import type { ObjectType } from "@r_masseater/fu4-expression-checker/value-types";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type {
  Job,
  Workflow,
  WorkflowCallEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec, String as Str } from "effect";

import type { ExprEnv } from "./expression-text/index.ts";

/** @hime5 fu4-actionlint-rules.expression.github-script-uses */
export const GITHUB_SCRIPT = "actions/github-script@";

const stringMap = (): ObjectType => mapOf(STRING_EXPR);

const stringEntry = (name: string): readonly [string, typeof STRING_EXPR] => [name, STRING_EXPR];

export const stringProps = (names: readonly string[]): ObjectType => {
  const entries = pipe(names, Arr.map(stringEntry));
  return strict(Rec.fromEntries(entries));
};

const actionOutputs = (metadata: ActionMetadata): ObjectType => {
  if (metadata.skipOutputs) {
    return loose();
  }
  return stringProps(pipe(Rec.keys(metadata.outputs), Arr.map(Str.toLowerCase)));
};

export const actionOutputsOf =
  ({ callees }: ExprEnv) =>
  (uses: Option.Option<Text>): ObjectType =>
    Option.match(uses, {
      onNone: stringMap,
      onSome: ({ value }) => {
        if (Str.startsWith(GITHUB_SCRIPT)(value)) {
          return loose();
        }
        return Option.match(callees.action(value), { onNone: stringMap, onSome: actionOutputs });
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

const outputsOf = ({ callees }: ExprEnv, info: JobInfo): ObjectType => {
  if (info.type === "steps") {
    return stringProps(info.outputs);
  }
  return pipe(
    info.uses,
    Option.flatMap(({ value }) => callees.workflow(value)),
    Option.match({
      onNone: stringMap,
      onSome: ({ outputs }) => stringProps(Rec.keys(outputs)),
    }),
  );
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
        props = Rec.set(props, id, strict({ outputs, result: STRING_EXPR }));
      }
    }
    return strict(props);
  };

export const callEventOf = (workflow: Workflow): Option.Option<WorkflowCallEvent> =>
  pipe(
    workflow.on ?? [],
    Arr.findFirst((event): event is WorkflowCallEvent => event.type === "workflow_call"),
  );

const outputsType = (info: JobInfo): ObjectType => {
  if (info.type === "call") {
    return loose();
  }
  return stringProps(info.outputs);
};

const jobsType = (infos: Readonly<Record<string, JobInfo>>): ObjectType =>
  strict(
    pipe(
      infos,
      Rec.map((info) => strict({ outputs: outputsType(info) })),
    ),
  );

export const callOutputsJobs = (workflow: Workflow): Option.Option<ObjectType> =>
  pipe(
    callEventOf(workflow),
    Option.filter((call) => !Rec.isEmptyRecord(call.outputs)),
    Option.map(() => jobInfos(workflow)),
    Option.filter((infos) => !Rec.isEmptyRecord(infos)),
    Option.map(jobsType),
  );
