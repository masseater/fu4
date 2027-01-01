import { EXPRESSION_CLOSE } from "@r_masseater/fu4-rule-kit/expression-fence";
import { containsExpression } from "@r_masseater/fu4-workflow-model/expression-text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { pipe } from "effect";

import { mapChecked } from "./checked.ts";
import type { FoundType } from "./checked.ts";
import type { ExprEnv, Key } from "./env.ts";
import { checkSource } from "./source.ts";
import { assignedString } from "./strings.ts";

/** @hime5 fu4-actionlint-rules.expression.condition-start */
const START = 0;

export const conditionOf = (env: ExprEnv, text: Text, key: Key): FoundType => {
  if (containsExpression(text.value)) {
    return assignedString(env)(text, key);
  }
  return pipe(
    checkSource(env)({ untrusted: false, key })(`${text.value}${EXPRESSION_CLOSE}`, {
      text,
      offset: START,
    }),
    mapChecked(({ type }) => type),
  );
};
