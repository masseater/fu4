import { String as Str } from "effect";

/** @hime5 fu4-rule-kit.expression-fence.open */
export const EXPRESSION_OPEN = "${{";

/** @hime5 fu4-rule-kit.expression-fence.close */
export const EXPRESSION_CLOSE = "}}";

export const isFenced = (raw: string): boolean =>
  Str.startsWith(EXPRESSION_OPEN)(raw) && Str.endsWith(EXPRESSION_CLOSE)(raw);
