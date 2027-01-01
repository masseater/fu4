import { quote } from "@r_masseater/fu4-rule-kit/text";
import { parseGoFloat } from "@r_masseater/fu4-workflow-model/go-numbers";
import { Option, String as Str } from "effect";

/** @hime5 fu4-actionlint-rules.trigger-rules.boolean-words */
const BOOLEANS = new Set(["true", "false"]);

export const floatError = (text: string): Option.Option<string> =>
  Option.match(parseGoFloat(text), {
    onNone: () => Option.some(`strconv.ParseFloat: parsing ${quote(text)}: invalid syntax`),
    onSome: () => Option.none(),
  });

export const isBoolean = (text: string): boolean => BOOLEANS.has(Str.toLowerCase(text));
