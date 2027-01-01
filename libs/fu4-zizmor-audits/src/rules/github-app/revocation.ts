import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/common";
import { Option } from "effect";

import { extracted, toolkitBool } from "#/expressions/index.ts";
import type { Confidence } from "#/findings/index.ts";

export const revocation = (value: EnvValue): Option.Option<readonly [Confidence, string]> =>
  Option.match(toolkitBool(value), {
    onSome: (skip) =>
      Option.liftPredicate(["high", "token revocation disabled here"] as const, () => skip),
    onNone: () =>
      Option.liftPredicate(
        ["low", "token revocation conditionally disabled here"] as const,
        () => value.type === "string" && extracted(value.value).fenced,
      ),
  });
