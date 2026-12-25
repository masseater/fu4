import { Effect, Option } from "effect";

import type { Drafts, OutsideContext, Produced } from "#/audit-workflows/audit.ts";
import type { FindingDraft } from "#/audit-workflows/finding-model.ts";
import type { GitHubClient, GitHubEffect } from "#/audit-workflows/github.ts";

import type { UsesTarget } from "./uses-targets.ts";

/** @hime5 fu4-rules.online.reported-failures */
const reported = new Set<string>();

const warned = (message: string): Effect.Effect<Drafts> => {
  if (reported.has(message)) {
    return Effect.succeed([]);
  }
  reported.add(message);
  return Effect.logWarning(`zizmor: ${message}`).pipe(Effect.as<Drafts>([]));
};

export const withGitHub =
  (context: OutsideContext) =>
  (run: (client: GitHubClient) => GitHubEffect<Drafts>): Produced =>
    Option.match(context.github, {
      onNone: (): Produced => [],
      onSome: (client) =>
        run(client).pipe(Effect.catchTag("GitHubError", (failure) => warned(failure.message))),
    });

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
    withGitHub(context)((client) =>
      Option.match(gather(target), {
        onNone: () => Effect.succeed<Drafts>([]),
        onSome: (found) => run({ client, found, target, context }),
      }),
    );

export const draftsIf =
  (draft: FindingDraft) =>
  (condition: boolean): Drafts => {
    if (condition) {
      return [draft];
    }
    return [];
  };
