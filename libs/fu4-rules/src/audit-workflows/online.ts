import { Effect, Option, pipe } from "effect";

import type { AnyAudit, Drafts, OutsideContext, Produced } from "#/audit-workflows/audit.ts";
import type { FindingDraft } from "#/audit-workflows/finding-model.ts";
import type { GitHubClient } from "#/audit-workflows/github.ts";
import { GitHubError } from "#/github/index.ts";
import type { GitHubEffect } from "#/github/index.ts";

import { targetName } from "./uses-targets.ts";
import type { UsesTarget } from "./uses-targets.ts";

/** @hime5 fu4-rules.online.turned-on */
const TURNED_ON = "settings: { zizmor: { online: true } }";

export const needsOnline: NonNullable<AnyAudit["needs"]> = ({ online }) =>
  pipe(
    Option.some(TURNED_ON),
    Option.filter(() => !online),
  );

export const asking =
  (target: UsesTarget, github: GitHubEffect<GitHubClient>) =>
  (run: (client: GitHubClient) => GitHubEffect<Drafts>): GitHubEffect<Drafts> =>
    github.pipe(
      Effect.flatMap(run),
      Effect.mapError(({ message }) =>
        GitHubError.make({ message: `cannot ask GitHub about ${targetName(target)}: ${message}` }),
      ),
    );

export interface OnlineCall<Found> {
  readonly client: GitHubClient;
  readonly found: Found;
  readonly target: UsesTarget;
  readonly context: OutsideContext;
}

export const onlineCheck =
  <Found>(gather: (target: UsesTarget) => Option.Option<Found>) =>
  (run: (call: OnlineCall<Found>) => GitHubEffect<Drafts>) =>
  (target: UsesTarget, context: OutsideContext): Produced =>
    pipe(
      context.github,
      Option.flatMap((github) =>
        Option.map(gather(target), (found) =>
          asking(target, github)((client) => run({ client, found, target, context })),
        ),
      ),
      Option.getOrElse((): Produced => []),
    );

export const draftsIf =
  (draft: FindingDraft) =>
  (condition: boolean): Drafts => {
    if (condition) {
      return [draft];
    }
    return [];
  };
