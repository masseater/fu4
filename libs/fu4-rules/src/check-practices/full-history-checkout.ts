import { Option, Record as Rec, pipe } from "effect";

import { actionOf, noop, workflowRule } from "#/check-workflows/index.ts";
import type { Visitor } from "#/check-workflows/index.ts";
import type { Rule } from "#/fu4.ts";

/** @hime5 fu4-rules.full-history-checkout.depth */
const DEPTH = "fetch-depth";

/** @hime5 fu4-rules.full-history-checkout.whole-history */
const WHOLE_HISTORY = "0";

/**
 * @hime5 fu4-rules.full-history-checkout.rule
 * @internal
 */
export const fullHistoryCheckout: Rule = workflowRule({
  description:
    "Reports fetch-depth: 0, because the whole history is downloaded on every run and grows with the repository",
  docs: "https://github.com/actions/checkout#fetch-all-history-for-all-tags-and-branches",
  visitor: (fail): Visitor => ({
    ...noop(),
    step: (step): void => {
      const depths = pipe(
        actionOf(step),
        Option.flatMap(({ inputs }) => Option.fromNullishOr(inputs)),
        Option.flatMap(Rec.get(DEPTH)),
        Option.filter((input) => input.value.value === WHOLE_HISTORY),
        Option.toArray,
      );
      for (const input of depths) {
        fail(
          input.name,
          "fetches the whole history with `fetch-depth: 0`. The download grows with the repository on every run. Fetch only the commits the job reads.",
        );
      }
    },
  }),
});
