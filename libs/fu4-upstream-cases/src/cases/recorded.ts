import { Array as Arr, Effect, Equal, FileSystem, Path, String as Str, pipe } from "effect";

/** @hime5 fu4-upstream-cases.cases.outcome */
export interface Outcome {
  readonly id: string;
  readonly want: unknown;
  readonly have: unknown;
}

/** @hime5 fu4-upstream-cases.cases.verdict */
export interface Verdict<Case extends Outcome = Outcome> {
  readonly unexpected: readonly Case[];
  readonly fixed: readonly string[];
}

/** @hime5 fu4-upstream-cases.cases.as-recorded */
export const AS_RECORDED: Verdict = { unexpected: [], fixed: [] };

const idOf = ({ id }: Outcome): string => id;

const asRecorded = ({ want, have }: Outcome): boolean => Equal.equals(want, have);

export const verdictOf =
  <Case extends Outcome>(
    known: readonly string[],
    passes: (outcome: Case) => boolean = asRecorded,
  ) =>
  (outcomes: readonly Case[]): Verdict<Case> => {
    const [unchanged, failing] = [
      pipe(outcomes, Arr.filter(passes)),
      pipe(
        outcomes,
        Arr.filter((outcome) => !passes(outcome)),
      ),
    ];
    return {
      unexpected: pipe(
        failing,
        Arr.filter(({ id }) => !Arr.contains(known, id)),
      ),
      fixed: pipe(unchanged, Arr.map(idOf), Arr.intersection(known)),
    };
  };

export const knownIds = (text: string): readonly string[] =>
  pipe(
    Str.split("\n")(text),
    Arr.map((line) => Str.trim(Arr.headNonEmpty(Str.split(" #")(line)))),
    Arr.filter(Str.isNonEmpty),
  );

const fixtureBytes = Effect.fn(function* fixtureBytes(module: string, fixture: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = yield* path.fromFileUrl(new URL(fixture, module));
  const bytes = yield* fileSystem.readFile(file);
  return Uint8Array.from(bytes);
});

/** @internal */
export const fixtureText = Effect.fn(function* fixtureText(module: string, fixture: string) {
  const bytes = yield* fixtureBytes(module, fixture);
  return new TextDecoder().decode(bytes);
});

/** @internal */
export const gzippedFixtureText = Effect.fn(function* gzippedFixtureText(
  module: string,
  fixture: string,
) {
  const bytes = yield* fixtureBytes(module, fixture);
  const plain = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return yield* Effect.promise(() => new Response(plain).text());
});
