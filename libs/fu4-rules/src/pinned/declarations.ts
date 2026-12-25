import { reasonOf } from "@r_masseater/quinvaro";
import { Array as Arr, Cause, Effect, Option, Result, pipe } from "effect";

import type { RuleContext, Source } from "#/fu4.ts";
import { GitHubError, withServices } from "#/github/index.ts";
import type { GitHubEffect } from "#/github/index.ts";

import { fetched } from "./fetch.ts";
import type { Files } from "./fetch.ts";
import { kept } from "./keep.ts";
import { pinnedOf } from "./spec.ts";
import type { Pinned } from "./spec.ts";

/** @hime5 fu4-rules.pinned-declarations.concurrent */
const CONCURRENT = { concurrency: "unbounded" } as const;

export interface Definition<Value> {
  readonly kind: string;
  readonly filesIn: (path: string) => Files;
  readonly read: (source: Source) => Result.Result<Value, string>;
}

export type Lookup<Value> = (spec: string) => Option.Option<Value>;

const refusal =
  ({ spec }: Pinned) =>
  (cause: Cause.Cause<unknown>): GitHubError =>
    GitHubError.make({
      message: `cannot read what ${spec} declares: ${pipe(cause, Cause.squash, reasonOf)}`,
    });

const decoding =
  <Value>({ read }: Definition<Value>, parseYaml: RuleContext["parseYaml"]) =>
  (text: string): GitHubEffect<Value> =>
    Result.match(read(parseYaml(text)), {
      onFailure: (message) => Effect.fail(GitHubError.make({ message })),
      onSuccess: Effect.succeed,
    });

const declaredBy = <Value>(
  definition: Definition<Value>,
  parseYaml: RuleContext["parseYaml"],
): ((pinned: Pinned) => GitHubEffect<readonly [string, Value]>) => {
  const decode = decoding(definition, parseYaml);
  return (pinned) => {
    const readable = Effect.tap(fetched(pinned, definition.filesIn(pinned.path)), decode);
    return kept(`${definition.kind} ${pinned.spec}`, readable).pipe(
      Effect.flatMap(decode),
      Effect.map((value) => [pinned.spec, value] as const),
      withServices,
      Effect.catchCause((cause) => pipe(cause, refusal(pinned), Effect.fail)),
    );
  };
};

export const declarations =
  <Value>(definition: Definition<Value>) =>
  (parseYaml: RuleContext["parseYaml"]) =>
  (specs: readonly string[]): GitHubEffect<Lookup<Value>> =>
    pipe(
      Arr.dedupe(specs),
      Arr.flatMap((spec) => Option.toArray(pinnedOf(spec))),
      Effect.forEach(declaredBy(definition, parseYaml), CONCURRENT),
      Effect.map((entries) => {
        const found = new Map(entries);
        return (spec) => Option.fromNullishOr(found.get(spec));
      }),
    );
