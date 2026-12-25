import { Array as Arr, Effect, pipe } from "effect";

import type { Drafts, Produced } from "#/audit-workflows/audit.ts";
import type { GitHubEffect } from "#/github/index.ts";

/** @hime5 fu4-rules.produced.unbounded */
const UNBOUNDED = { concurrency: "unbounded" } as const;

const isReady = (part: Produced): part is Drafts => !Effect.isEffect(part);

export const pending = (part: Produced): GitHubEffect<Drafts> => {
  if (isReady(part)) {
    return Effect.succeed(part);
  }
  return part;
};

const allPending = (parts: readonly Produced[]): GitHubEffect<Drafts> => {
  const effects = pipe(parts, Arr.map(pending));
  return Effect.map(Effect.all(effects, UNBOUNDED), Arr.flatten);
};

export const combined = (parts: readonly Produced[]): Produced => {
  const ready = pipe(parts, Arr.filter(isReady));
  if (ready.length === parts.length) {
    return Arr.flatten(ready);
  }
  return allPending(parts);
};

export const producedBy =
  <Item>(each: (item: Item) => Produced) =>
  (items: readonly Item[]): Produced =>
    combined(pipe(items, Arr.map(each)));
