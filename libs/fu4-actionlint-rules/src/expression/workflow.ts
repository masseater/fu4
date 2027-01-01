import type { Workflow } from "@r_masseater/fu4-workflow-model/model";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe, Record as Rec } from "effect";

import type { Checked } from "./checked.ts";
import type { ExprEnv } from "./env.ts";
import { withEventVars } from "./event-vars.ts";
import type { EventVars } from "./event-vars.ts";
import { checkEvents } from "./events.ts";
import { callEventOf } from "./outputs.ts";
import { checkConcurrency, checkDefaults, checkEnv } from "./sections.ts";
import { checkString } from "./strings.ts";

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
