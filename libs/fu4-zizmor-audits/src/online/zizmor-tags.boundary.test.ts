import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { AS_RECORDED, verdictOf, zizmorUnits } from "@r_masseater/fu4-upstream-cases/cases";
import type { Outcome } from "@r_masseater/fu4-upstream-cases/cases";
import { Array as Arr, Effect, ManagedRuntime, Schema, Option, pipe } from "effect";
import { afterAll, expect, test } from "vite-plus/test";

import { bestTag } from "./github-refs.ts";

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.tag */
const Tag = Schema.Tuple([Schema.String, Schema.String]);

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.tag-case */
const TagCase = Schema.Struct({
  id: Schema.String,
  tags: Schema.Array(Tag),
  subpath: Schema.NullOr(Schema.String),
  commit: Schema.String,
  result: Schema.NullOr(Schema.String),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.recorded */
const recorded = zizmorUnits(
  Schema.Struct({
    bestTag: Schema.Array(TagCase),
  }),
);

type Units = Effect.Success<typeof recorded>;

type Case<Kind extends keyof Units> = Units[Kind][number];

const tagOf = ([name, commit]: readonly [string, string]): { name: string; commit: string } => ({
  name,
  commit,
});

const tag = (found: Case<"bestTag">): Outcome => ({
  id: found.id,
  want: found.result,
  have: pipe(
    found.tags,
    Arr.map(tagOf),
    bestTag(Option.fromNullishOr(found.subpath))(found.commit),
    Option.map((best) => best.name),
    Option.getOrNull,
  ),
});

/** @hime5 fu4-zizmor-audits.test.zizmor-tags.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

test("matches zizmor's unit tests for tags", () =>
  Effect.gen(function* matchesZizmorTags() {
    const units = yield* recorded;
    const outcomes = pipe(units.bestTag, Arr.map(tag));

    expect(verdictOf([])(outcomes)).toStrictEqual(AS_RECORDED);
  }).pipe(services.runPromise));
