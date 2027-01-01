import { Effect, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import { failedWith } from "./errors.ts";
import type { GenerateDataError } from "./errors.ts";

/** @internal */
export const fetchText = (
  url: string,
): Effect.Effect<string, GenerateDataError, HttpClient.HttpClient> =>
  HttpClient.get(url).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap((response) => response.text),
    Effect.mapError(failedWith(`could not fetch ${url}`)),
    Effect.withSpan("fu4.fetch", { attributes: { "url.full": url } }),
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
