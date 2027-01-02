import { assignable, BOOL_EXPR, describe } from "@r_masseater/fu4-expression-checker/value-types";
import type { ExprType } from "@r_masseater/fu4-expression-checker/value-types";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { given, when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { pipe } from "effect";

import { expecting } from "./checked.ts";
import { conditionOf } from "./condition-type.ts";
import type { ExprEnv, Key, Maybe } from "./env.ts";

const expectCondition =
  (text: Text) =>
  (type: ExprType): readonly Finding[] =>
    when(!assignable(BOOL_EXPR)(type), () => ({
      at: text,
      message: `"if" condition should be type "bool" but got type ${quote(describe(type))}`,
    }));

export const checkIf =
  (env: ExprEnv) =>
  (found: Maybe<Text>, key: Key): readonly Finding[] =>
    given((text: Text) => pipe(conditionOf(env, text, key), expecting(expectCondition(text))))(
      found,
    );
