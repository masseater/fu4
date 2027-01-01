import type { EnvValue } from "@r_masseater/fu4-zizmor-documents/env";
import { Option } from "effect";

import { extracted, toolkitBool } from "#/expressions/index.ts";

export const revocation = (value: EnvValue): Option.Option<string> =>
  Option.match(toolkitBool(value), {
    onSome: (skip) => Option.liftPredicate("token revocation disabled here", () => skip),
    onNone: () =>
      Option.liftPredicate(
        "token revocation conditionally disabled here",
        () => value.type === "string" && extracted(value.value).fenced,
      ),
  });
