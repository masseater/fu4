import { Array as Arr, Effect, Option, Predicate, Schema, String as Str, pipe } from "effect";
import type { HttpClient } from "effect/http";
import { Liquid } from "liquidjs";
import { parse as parseYaml } from "yaml";

import { failedWith } from "#/generate-data/errors.ts";
import type { GenerateDataError } from "#/generate-data/errors.ts";
import { fetchText } from "#/generate-data/fetch.ts";
import { DOCS_ROOT } from "#/generate-data/sources.ts";

import { dataTag } from "./data-tag.ts";
import { IF_VERSION } from "./if-version.ts";
import { Octicon } from "./octicon.ts";

/** @hime5 fu4-github-data.generate-data.pipe-char */
const PIPE = "|";

const isEmptyRow = (line: string): boolean =>
  Str.startsWith(PIPE)(line) && Str.trim(Str.slice(PIPE.length)(line)) === PIPE;

/** @hime5 fu4-github-data.generate-data.reusables-group */
const REUSABLES = "reusables";

/** @hime5 fu4-github-data.generate-data.run */
type Run = <Value>(
  effect: Effect.Effect<Value, GenerateDataError, HttpClient.HttpClient>,
) => Promise<Value>;

/** @hime5 fu4-github-data.generate-data.render */
type Render = (source: string) => Effect.Effect<string, GenerateDataError>;

const decodeString = Schema.decodeUnknownEffect(Schema.String);

const valueAt = (data: unknown, keys: readonly string[]): string => {
  if (!Arr.isReadonlyArrayNonEmpty(keys)) {
    return pipe(
      Option.liftPredicate(data, Predicate.isString),
      Option.getOrElse(() => ""),
    );
  }
  const [key, ...rest] = keys;
  return pipe(
    Option.liftPredicate(data, Predicate.hasProperty(key)),
    Option.map((found) => valueAt(found[key], rest)),
    Option.getOrElse(() => ""),
  );
};

const makeEngine = (run: Run): Render => {
  const engine = new Liquid();
  const cache = new Map<string, Promise<string>>();
  const fetchCached = (url: string): Effect.Effect<string, GenerateDataError> =>
    Effect.tryPromise({
      try: () => {
        const pending = cache.getOrInsertComputed(url, () => run(fetchText(url)));
        return pending;
      },
      catch: failedWith(`could not fetch ${url}`),
    });
  const render: Render = (source) =>
    Effect.tryPromise({
      try: (): Promise<unknown> => engine.parseAndRender(source),
      catch: failedWith("could not render docs"),
    }).pipe(Effect.flatMap(decodeString), Effect.mapError(failedWith("could not render docs")));
  const resolve = (path: string): Effect.Effect<string, GenerateDataError> => {
    const keys = Str.split(path, ".");
    const [group, file, ...rest] = keys;
    if (group === REUSABLES) {
      return fetchCached(`${DOCS_ROOT}/data/${Arr.join(keys, "/")}.md`).pipe(
        Effect.flatMap((source) => render(Str.trim(source))),
      );
    }
    return fetchCached(`${DOCS_ROOT}/data/${group}/${file ?? ""}.yml`).pipe(
      Effect.flatMap((source) => render(valueAt(parseYaml(source), rest))),
    );
  };
  engine.registerTag("ifversion", IF_VERSION);
  engine.registerTag("octicon", Octicon);
  engine.registerTag(
    "data",
    dataTag((path) => run(resolve(path))),
  );
  return render;
};

/** @internal */
export const renderDocs = Effect.fn(function* renderDocs(
  url: string,
): Effect.fn.Return<string, GenerateDataError, HttpClient.HttpClient> {
  const context = yield* Effect.context<HttpClient.HttpClient>();
  const render = makeEngine((effect) => Effect.runPromiseWith(context)(effect));
  const source = yield* fetchText(url);
  const output = yield* render(source);
  return pipe(
    Str.split(output, "\n"),
    Arr.filter((line) => !isEmptyRow(line)),
    Arr.join("\n"),
  );
});
