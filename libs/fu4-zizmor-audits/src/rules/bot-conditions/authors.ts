import type { WorkflowInput } from "@r_masseater/fu4-zizmor-documents/input";
import { Array as Arr, Boolean as Bool, Option, Record as Rec, String as Str, pipe } from "effect";

import { fixedBy, rewriteWithin } from "#/findings/index.ts";
import type { FindingDraft, SymbolicLocation } from "#/findings/index.ts";

import type { Spoof } from "./walk.ts";

/** @hime5 fu4-zizmor-audits.bot-conditions.author */
interface Author {
  readonly name: string;
  readonly id: string;
}

const user = (path: string): Author => ({
  name: `github.event.${path}.login`,
  id: `github.event.${path}.id`,
});

/** @hime5 fu4-zizmor-audits.bot-conditions.author-by-event */
const AUTHOR_BY_EVENT: Readonly<Record<string, Author>> = {
  issue_comment: user("comment.user"),
  discussion_comment: user("comment.user"),
  pull_request_review: user("review.user"),
  pull_request_review_comment: user("comment.user"),
  issues: user("issue.user"),
  discussion: user("discussion.user"),
  pull_request: user("pull_request.user"),
  pull_request_target: user("pull_request.user"),
  release: user("release.author"),
  milestone: user("milestone.creator"),
  create: user("sender"),
  delete: user("sender"),
  label: user("sender"),
  project: user("sender"),
  fork: user("sender"),
  watch: user("sender"),
  public: user("sender"),
};

/** @hime5 fu4-zizmor-audits.bot-conditions.only */
const ONLY = 1;

const authorOf = (workflow: WorkflowInput): Option.Option<Author> =>
  pipe(
    Option.some([...workflow.model.on.events.keys()]),
    Option.filter((events) => events.length === ONLY),
    Option.flatMap(Arr.head),
    Option.flatMap((event) => Rec.get(AUTHOR_BY_EVENT, event)),
  );

export const withAuthor =
  (workflow: WorkflowInput, { route }: SymbolicLocation, { raw, actor }: Spoof) =>
  (draft: FindingDraft): FindingDraft =>
    pipe(
      Option.all([authorOf(workflow), actor]),
      Option.match({
        onNone: () => draft,
        onSome: ([author, { raw: spoofable, named }]) => {
          const field = Bool.match(named, { onTrue: () => author.name, onFalse: () => author.id });
          return fixedBy(rewriteWithin(route, raw, Str.replace(spoofable, field)))(draft);
        },
      }),
    );
