import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { eachEvent, findingRule, given } from "@r_masseater/fu4-workflow-model/visiting";
import type { Check, Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type {
  Event,
  EventFilter,
  Snapshot,
  WebhookEvent,
} from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, String as Str } from "effect";

import { validatePath, validateRef } from "./glob/index.ts";
import type { InvalidGlob } from "./glob/index.ts";

/** @hime5 fu4-actionlint-rules.workflow-rules.note */
const NOTE =
  "note: filter pattern syntax is explained at https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions#filter-pattern-cheat-sheet";

/** @hime5 fu4-actionlint-rules.workflow-rules.columns-from-one */
const COLUMNS_FROM_ONE = 1;

/** @hime5 fu4-actionlint-rules.workflow-rules.no-column */
const NO_COLUMN = 0;

const shiftOf = (text: Text, error: InvalidGlob): number => {
  const quote = Number(text.quoted);
  if (error.column === NO_COLUMN) {
    return quote;
  }
  return quote + error.column - COLUMNS_FROM_ONE;
};

const findingsOf = (text: Text, errors: readonly InvalidGlob[]): readonly Finding[] =>
  pipe(
    errors,
    Arr.map((error) => ({
      at: { line: text.line, column: text.column + shiftOf(text, error), within: text },
      message: `${error.message}. ${NOTE}`,
    })),
  );

const nonEmpty = (filter: EventFilter | undefined): readonly Text[] =>
  pipe(
    Option.fromNullishOr(filter),
    Option.match({ onNone: (): readonly Text[] => [], onSome: (found) => found.values }),
    Arr.filter((value) => Str.isNonEmpty(value.value)),
  );

const checkRef: Check<Text> = (text) => {
  if (Str.isEmpty(text.value)) {
    return [];
  }
  return findingsOf(text, validateRef(text.value));
};

const checkPath: Check<Text> = (text) => findingsOf(text, validatePath(text.value));

const checkWebhook = (event: WebhookEvent): readonly Finding[] => [
  ...pipe(
    [event.branches, event.branchesIgnore, event.tags, event.tagsIgnore],
    Arr.flatMap(nonEmpty),
    Arr.flatMap(checkRef),
  ),
  ...pipe([event.paths, event.pathsIgnore], Arr.flatMap(nonEmpty), Arr.flatMap(checkPath)),
];

const checkEvent: Check<Event> = (event) => {
  if (event.type === "image_version") {
    return pipe(event.versions, Arr.flatMap(checkRef));
  }
  if (event.type === "webhook") {
    return checkWebhook(event);
  }
  return [];
};

/** @hime5 fu4-actionlint-rules.workflow-rules.glob-rule */
export const glob: Rule = findingRule({
  description: "Reports invalid branch, tag and path filter patterns",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-glob-pattern",
  kinds: [INPUT_KIND.workflow],
  checks: () => ({
    workflowPre: eachEvent(checkEvent),
    jobPre: ({ snapshot }) => given(({ version }: Snapshot) => given(checkRef)(version))(snapshot),
  }),
});
