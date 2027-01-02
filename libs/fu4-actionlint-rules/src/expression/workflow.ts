import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type { Workflow } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import { checkEvents, withEventVars } from "./event-inputs/index.ts";
import type { EventVars } from "./event-inputs/index.ts";
import type { Checked, ExprEnv } from "./expression-text/index.ts";
import { checkConcurrency, checkDefaults, checkEnv, checkString } from "./expression-text/index.ts";
import { callEventOf } from "./outputs.ts";

export const checkWorkflow =
  (env: ExprEnv) =>
  (workflow: Workflow): Checked<EventVars> => {
    const { value: vars, findings } = checkEvents(env)(workflow.on ?? []);
    const after = withEventVars(env)(vars);
    return {
      value: vars,
      findings: [
        ...checkString(env)(workflow.name, ""),
        ...findings,
        ...checkString(after)(workflow.runName, "run-name"),
        ...checkEnv(after)(workflow.env, "env"),
        ...checkDefaults(after)(workflow.defaults, ""),
        ...checkConcurrency(after)(workflow.concurrency, "concurrency"),
      ],
    };
  };

export const checkCallOutputs =
  (env: ExprEnv): Check<Workflow> =>
  (workflow) =>
    pipe(
      Option.toArray(callEventOf(workflow)),
      Arr.flatMap(({ outputs }) => Rec.values(outputs)),
      Arr.flatMap(({ value }) =>
        checkString(env)(value, "on.workflow_call.outputs.<output_id>.value"),
      ),
    );
