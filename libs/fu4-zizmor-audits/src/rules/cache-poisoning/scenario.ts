import type { YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { EVENT } from "@r_masseater/fu4-rule-kit/events";
import { isNull, valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import type { NormalJob, WorkflowInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import { usageOf } from "#/coordinates/index.ts";
import { hasEvent } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

import type { ReleaseTrigger, Scenario } from "./control.ts";
import { PUBLISHERS } from "./coordinates.ts";

/** @hime5 fu4-zizmor-audits.cache-poisoning.release-branch */
const RELEASE_BRANCH_MARK = "release" as const;

/** @hime5 fu4-zizmor-audits.cache-poisoning.tag-keys */
const TAG_KEYS = ["tags", "tags-ignore"];

const pushBody = (workflow: WorkflowInput): Option.Option<YamlNode> =>
  pipe(
    Option.fromNullishOr(workflow.model.on.events.get(EVENT.push)),
    Option.flatMap((push) => {
      if (push.type === "body") {
        return Option.some(push.node);
      }
      return Option.none();
    }),
  );

const hasKey =
  (node: YamlNode) =>
  (key: string): boolean =>
    Option.exists(valueAt(key)(node), (value) => !isNull(value));

const hasTagFilter = (node: YamlNode): boolean => pipe(TAG_KEYS, Arr.some(hasKey(node)));

const isReleaseBranch = (branch: YamlNode): boolean =>
  pipe(Str.toLowerCase(branch.value), Str.includes(RELEASE_BRANCH_MARK));

const hasReleaseBranch = (branches: YamlNode): boolean =>
  pipe(branches.children, Arr.some(isReleaseBranch));

/** @hime5 fu4-zizmor-audits.cache-poisoning.release-checks */
const RELEASE_CHECKS: readonly (readonly [ReleaseTrigger, (workflow: WorkflowInput) => boolean])[] =
  [
    ["tag-push", (workflow): boolean => pipe(pushBody(workflow), Option.exists(hasTagFilter))],
    [
      "release-branch-push",
      (workflow): boolean =>
        pipe(
          pushBody(workflow),
          Option.flatMap(valueAt("branches")),
          Option.exists(hasReleaseBranch),
        ),
    ],
    ["release-event", (workflow): boolean => hasEvent(workflow)(EVENT.release)],
  ];

const releaseTriggers = (workflow: WorkflowInput): readonly ReleaseTrigger[] =>
  pipe(
    RELEASE_CHECKS,
    Arr.filter(([, check]) => check(workflow)),
    Arr.map(([trigger]) => trigger),
  );

const isPublisher = (step: StepView): boolean =>
  pipe(
    PUBLISHERS,
    Arr.some((publisher) => Option.isSome(usageOf(publisher)(step))),
  );

export const scenarioOf =
  (job: NormalJob) =>
  (steps: readonly StepView[]): Option.Option<Scenario> => {
    const triggers = releaseTriggers(job.workflow);
    if (Arr.isReadonlyArrayNonEmpty(triggers)) {
      return Option.some({ type: "triggers", triggers });
    }
    return pipe(
      steps,
      Arr.findFirst(isPublisher),
      Option.map((publisher) => ({ type: "action", publisher })),
    );
  };
