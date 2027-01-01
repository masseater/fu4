import {
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Result,
  Schema,
  SemVer,
  SemVerRange,
  String as Str,
  pipe,
} from "effect";

import { GitHubError, isOk } from "#/github/index.ts";
import type { GitHubEffect, Reply } from "#/github/index.ts";
import type { Advisory } from "#/model/index.ts";

import { decoded } from "./rest.ts";
import type { Session } from "./rest.ts";

/** @hime5 fu4-github-client.repositories.query-url */
const QUERY = "https://api.osv.dev/v1/query";

/** @hime5 fu4-github-client.repositories.ecosystem */
const ECOSYSTEM = "GitHub Actions";

/** @hime5 fu4-github-client.repositories.version-range */
const VERSION_RANGE = "ECOSYSTEM";

/** @hime5 fu4-github-client.repositories.parts */
const PARTS = 3;

/** @hime5 fu4-github-client.repositories.missing-parts */
const MISSING_PARTS = ["0", "0"];

/** @hime5 fu4-github-client.repositories.or */
const OR = "|| ";

/** @hime5 fu4-github-client.repositories.spaced-operator */
const SPACED_OPERATOR = /(?<operator>[<>=]) +/gu;

/** @hime5 fu4-github-client.repositories.tag */
const TAG = /^v?(?<numbers>\d+(?:\.\d+){0,2})(?<label>[-+].+)?$/u;

/** @hime5 fu4-github-client.repositories.event */
const Event = Schema.Struct({
  introduced: Schema.optionalKey(Schema.String),
  fixed: Schema.optionalKey(Schema.String),
  last_affected: Schema.optionalKey(Schema.String),
});

/** @hime5 fu4-github-client.repositories.range */
const Range = Schema.Struct({ type: Schema.String, events: Schema.Array(Event) });

/** @hime5 fu4-github-client.repositories.last-known */
const LastKnown = Schema.Struct({
  last_known_affected_version_range: Schema.optionalKey(Schema.String),
});

/** @hime5 fu4-github-client.repositories.affected */
const Affected = Schema.Struct({
  package: Schema.Struct({ name: Schema.String }),
  ranges: Range.pipe(Schema.Array, Schema.optionalKey),
  database_specific: Schema.optionalKey(LastKnown),
});

/** @hime5 fu4-github-client.repositories.rated */
const Rated = Schema.Struct({ severity: Schema.optionalKey(Schema.String) });

/** @hime5 fu4-github-client.repositories.vulnerability */
const Vulnerability = Schema.Struct({
  id: Schema.String,
  withdrawn: Schema.optionalKey(Schema.String),
  affected: Schema.Array(Affected),
  database_specific: Schema.optionalKey(Rated),
});

/** @hime5 fu4-github-client.repositories.answer */
const Answer = Schema.Struct({ vulns: Vulnerability.pipe(Schema.Array, Schema.optionalKey) });

/** @hime5 fu4-github-client.repositories.question */
const Question = Schema.Struct({
  package: Schema.Struct({ name: Schema.String, ecosystem: Schema.String }),
});

const encodeQuestion = Schema.encodeEffect(Schema.fromJsonString(Question));

/** @hime5 fu4-github-client.repositories.encoder */
const encoder = new TextEncoder();

const decodeAnswer = decoded(Schema.decodeEffect(Schema.fromJsonString(Answer)));

const readAnswer = (reply: Reply): GitHubEffect<typeof Answer.Type> => {
  if (isOk(reply)) {
    return decodeAnswer(reply);
  }
  return Effect.fail(GitHubError.make({ message: `OSV responded with ${reply.status}` }));
};

const semVerOf = (tag: string): Option.Option<SemVer.SemVer> =>
  pipe(
    Str.match(TAG)(tag),
    Option.flatMap(({ groups }) => Option.fromNullishOr(groups)),
    Option.flatMap(({ numbers = "", label = "" }) => {
      const core = pipe(
        [...Str.split(numbers, "."), ...MISSING_PARTS],
        Arr.take(PARTS),
        Arr.join("."),
      );
      return Result.getSuccess(SemVer.parse(`${core}${label}`));
    }),
  );

const comparatorsOf = (event: typeof Event.Type): readonly string[] => [
  ...pipe(
    Option.toArray(Option.fromNullishOr(event.introduced)),
    Arr.map((version) => `${OR}>=${version}`),
  ),
  ...pipe(
    Option.toArray(Option.fromNullishOr(event.fixed)),
    Arr.map((version) => `<${version}`),
  ),
  ...pipe(
    Option.toArray(Option.fromNullishOr(event.last_affected)),
    Arr.map((version) => `<=${version}`),
  ),
];

const lastKnownOf = (affected: typeof Affected.Type): readonly string[] =>
  pipe(
    Option.fromNullishOr(affected.database_specific),
    Option.flatMap((known) => Option.fromNullishOr(known.last_known_affected_version_range)),
    Option.map(Str.replaceAll(",", " ")),
    Option.map(Str.replaceAll(SPACED_OPERATOR, "$<operator>")),
    Option.toArray,
  );

const isOpen = (range: typeof Range.Type): boolean =>
  Option.exists(Arr.last(range.events), ({ introduced }) => Predicate.isNotUndefined(introduced));

const writtenRange =
  (affected: typeof Affected.Type) =>
  (range: typeof Range.Type): string => {
    const bounds = pipe(range.events, Arr.flatMap(comparatorsOf));
    const written = pipe(
      Option.liftPredicate(range, isOpen),
      Option.match({
        onNone: () => bounds,
        onSome: () => [...bounds, ...lastKnownOf(affected)],
      }),
      Arr.join(" "),
    );
    return Str.slice(OR.length)(written);
  };

const rangesOf = (affected: typeof Affected.Type): readonly string[] =>
  pipe(
    affected.ranges ?? [],
    Arr.filter(({ type }) => type === VERSION_RANGE),
    Arr.map(writtenRange(affected)),
  );

const affects =
  (slug: string, version: SemVer.SemVer) =>
  (vulnerability: typeof Vulnerability.Type): GitHubEffect<boolean> =>
    pipe(
      vulnerability.affected,
      Arr.filter((affected) => affected.package.name === slug),
      Arr.flatMap(rangesOf),
      Arr.map(SemVerRange.parse),
      Result.all,
      Result.map(Arr.some((range) => SemVerRange.matches(range, version))),
      Result.mapError(({ message }) => GitHubError.make({ message })),
      Effect.fromResult,
    );

const advisoryOf = (vulnerability: typeof Vulnerability.Type): Advisory => ({
  id: vulnerability.id,
  severity: pipe(
    Option.fromNullishOr(vulnerability.database_specific),
    Option.flatMap((rated) => Option.fromNullishOr(rated.severity)),
    Option.getOrElse(() => ""),
  ),
});

const questionOf = (slug: string): Effect.Effect<Uint8Array> =>
  encodeQuestion({ package: { name: slug, ecosystem: ECOSYSTEM } }).pipe(
    Effect.map((question) => encoder.encode(question)),
    Effect.orDie,
  );

const isCurrent = ({ withdrawn }: typeof Vulnerability.Type): boolean =>
  Predicate.isUndefined(withdrawn);

export const vulnerabilitiesWith =
  ({ transport }: Session) =>
  (slug: string): GitHubEffect<readonly (typeof Vulnerability.Type)[]> =>
    questionOf(slug).pipe(
      Effect.flatMap((bytes) =>
        transport({
          method: "POST",
          url: QUERY,
          headers: { Accept: "application/json" },
          body: Option.some({ bytes, type: "application/json" }),
        }),
      ),
      Effect.flatMap(readAnswer),
      Effect.map(({ vulns = [] }) => pipe(vulns, Arr.filter(isCurrent))),
    );

export const advisoriesFor =
  (slug: string, tag: string) =>
  (vulnerabilities: readonly (typeof Vulnerability.Type)[]): GitHubEffect<readonly Advisory[]> =>
    pipe(
      semVerOf(tag),
      Option.match({
        onNone: () => Effect.succeed([]),
        onSome: (version) =>
          pipe(
            vulnerabilities,
            Effect.filter(affects(slug, version), { concurrency: "unbounded" }),
            Effect.map(Arr.map(advisoryOf)),
          ),
      }),
    );
