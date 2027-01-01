import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import type { Event, EventFilter, WebhookEvent } from "@r_masseater/fu4-workflow-model/model";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { eachEvent, noop, workflowRule } from "@r_masseater/fu4-workflow-model/visiting";
import type { Fail, Visitor } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, pipe } from "effect";

import { validatePath, validateRef } from "#/glob/index.ts";
import type { InvalidGlob } from "#/glob/index.ts";

/** @hime5 fu4-actionlint-rules.workflow-rules.note */
const NOTE =
  "note: filter pattern syntax is explained at https://docs.github.com/en/actions/using-workflows/workflow-syntax-for-github-actions#filter-pattern-cheat-sheet";

/** @hime5 fu4-actionlint-rules.workflow-rules.next */
const NEXT = 1;

/** @hime5 fu4-actionlint-rules.workflow-rules.none */
const NONE = 0;

const shiftOf = (text: Text, error: InvalidGlob): number => {
  const quote = Number(text.quoted);
  if (error.column === NONE) {
    return quote;
  }
  return quote + error.column - NEXT;
};

const reportErrors =
  (fail: Fail) =>
  (errors: readonly InvalidGlob[], text: Text): void => {
    for (const error of errors) {
      fail(
        { line: text.line, column: text.column + shiftOf(text, error), within: text },
        `${error.message}. ${NOTE}`,
      );
    }
  };

const nonEmpty = (filter: EventFilter | undefined): readonly Text[] =>
  pipe(
    Option.fromNullishOr(filter),
    Option.match({ onNone: (): readonly Text[] => [], onSome: (found) => found.values }),
    Arr.filter((value) => value.value.length > NONE),
  );

const checkRef =
  (fail: Fail) =>
  (text: Text): void => {
    if (text.value.length > NONE) {
      reportErrors(fail)(validateRef(text.value), text);
    }
  };

const checkWebhook =
  (fail: Fail) =>
  (event: WebhookEvent): void => {
    for (const filter of [event.branches, event.branchesIgnore, event.tags, event.tagsIgnore]) {
      for (const value of nonEmpty(filter)) {
        checkRef(fail)(value);
      }
    }
    for (const value of [...nonEmpty(event.paths), ...nonEmpty(event.pathsIgnore)]) {
      reportErrors(fail)(validatePath(value.value), value);
    }
  };

const checkEvent =
  (fail: Fail) =>
  (event: Event): void => {
    if (event.type === "image_version") {
      for (const version of event.versions) {
        checkRef(fail)(version);
      }
      return;
    }
    if (event.type === "webhook") {
      checkWebhook(fail)(event);
    }
  };

/** @hime5 fu4-actionlint-rules.workflow-rules.glob-rule */
export const glob: Rule = workflowRule({
  description: "Reports invalid branch, tag and path filter patterns",
  docs: "https://github.com/rhysd/actionlint/blob/main/docs/checks.md#check-glob-pattern",
  visitor: (fail): Visitor => ({
    ...noop(),
    workflowPre: eachEvent(checkEvent(fail)),
    jobPre: (job): void => {
      const version = pipe(
        Option.fromNullishOr(job.snapshot),
        Option.flatMap((snapshot) => Option.fromNullishOr(snapshot.version)),
      );
      for (const found of Option.toArray(version)) {
        checkRef(fail)(found);
      }
    },
  }),
});
