import { Effect, Schema } from "effect";
import type { Option } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { GenerateDataError, failedWith } from "./errors.ts";

/** @hime5 fu4-github-data.generate-data.not-found */
const NOT_FOUND = 404;

/** @internal */
export const fetchIfFound = (
  url: string,
): Effect.Effect<Option.Option<string>, GenerateDataError, HttpClient.HttpClient> =>
  HttpClient.get(url).pipe(
    Effect.flatMap((response) => {
      if (response.status === NOT_FOUND) {
        return Effect.succeedNone;
      }
      return HttpClientResponse.filterStatusOk(response).pipe(
        Effect.flatMap((found) => found.text),
        Effect.asSome,
      );
    }),
    Effect.mapError(failedWith(`could not fetch ${url}`)),
    Effect.withSpan("fu4.fetch", { attributes: { "url.full": url } }),
  );

/** @internal */
export const fetchText = (
  url: string,
): Effect.Effect<string, GenerateDataError, HttpClient.HttpClient> =>
  fetchIfFound(url).pipe(
    Effect.flatMap(Effect.fromOption),
    Effect.catchTag("NoSuchElementError", () =>
      Effect.fail(GenerateDataError.make({ message: `${url} does not exist` })),
    ),
  );

/** @internal */
export const fetchDecoded = <Value>(
  schema: Schema.Codec<Value, unknown>,
  what: string,
  url: string,
): Effect.Effect<Value, GenerateDataError, HttpClient.HttpClient> => {
  const decode = Schema.decodeEffect(Schema.fromJsonString(schema));
  return fetchText(url).pipe(
    Effect.flatMap((source) =>
      Effect.mapError(decode(source), failedWith(`could not read ${what}`)),
    ),
  );
};
