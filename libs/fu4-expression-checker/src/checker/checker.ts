import { Option } from "effect";

import { NOWHERE, availableAt } from "#/availability/index.ts";
import type { AvailabilityKey } from "#/availability/index.ts";
import type { Expr } from "#/syntax/index.ts";

import { checkIn } from "./check-in.ts";
import type { Checked } from "./check-in.ts";
import { varsFor } from "./context-types.ts";
import type { ContextTypes } from "./context-types.ts";

/** @hime5 fu4-expression-checker.checker.site */
export interface Site {
  readonly key: Option.Option<AvailabilityKey>;
  readonly untrusted: boolean;
  readonly configVars: Option.Option<readonly string[]>;
  readonly types: ContextTypes;
}

export const check = ({ key, types, untrusted, configVars }: Site): ((expr: Expr) => Checked) =>
  checkIn({
    ...Option.match(key, { onNone: () => NOWHERE, onSome: availableAt }),
    vars: varsFor(types),
    untrusted,
    configVars,
  });
