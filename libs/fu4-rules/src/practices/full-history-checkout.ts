import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { Rule } from "@r_masseater/fu4-rule-kit/engine";
import { actionOf, findingRule } from "@r_masseater/fu4-workflow-model/visiting";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

/** @hime5 fu4-rules.practices.depth */
const DEPTH = "fetch-depth";

/** @hime5 fu4-rules.practices.whole-history */
const WHOLE_HISTORY = "0";

/**
 * @hime5 fu4-rules.practices.full-history-checkout-rule
 * @internal
 */
export const fullHistoryCheckout: Rule = findingRule({
  description:
    "Reports fetch-depth: 0, because the whole history is downloaded on every run and grows with the repository",
  docs: "https://github.com/actions/checkout#fetch-all-history-for-all-tags-and-branches",
  kinds: [INPUT_KIND.workflow, INPUT_KIND.action],
  checks: () => ({
    step: (step) =>
      pipe(
        actionOf(step),
        Option.flatMap(({ inputs }) => Option.fromNullishOr(inputs)),
        Option.flatMap(Rec.get(DEPTH)),
        Option.filter(({ value }) => value.value === WHOLE_HISTORY),
        Option.toArray,
        Arr.map(({ name }) => ({
          at: name,
          message:
            "fetches the whole history with `fetch-depth: 0`. The download grows with the repository on every run. Fetch only the commits the job reads.",
        })),
      ),
  }),
});
