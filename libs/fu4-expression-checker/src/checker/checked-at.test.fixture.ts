import { Option, Result, pipe } from "effect";

import type { AvailabilityKey } from "#/availability/index.ts";
import { parse } from "#/syntax/index.ts";

import { check } from "./index.ts";

export const checkedAt = (
  source: string,
  key: AvailabilityKey,
): ReturnType<ReturnType<typeof check>> =>
  pipe(
    parse(`${source} }}`).result,
    Result.getOrThrow,
    check({
      key: Option.some(key),
      untrusted: true,
      configVars: Option.none(),
      types: {
        matrix: Option.none(),
        steps: Option.none(),
        needs: Option.none(),
        jobs: Option.none(),
        secrets: Option.none(),
        inputs: Option.none(),
        dispatchInputs: Option.none(),
      },
    }),
  );
