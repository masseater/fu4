import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import { Array as Arr, Predicate, String as Str } from "effect";

import type { Text } from "#/places/index.ts";

import type { Sink } from "./sink.ts";

/** @hime5 fu4-workflow-model.decoding.only-expected */
const ONLY_EXPECTED = 1;

/** @hime5 fu4-workflow-model.decoding.unexpected-input */
export interface UnexpectedInput {
  readonly key: Text;
  readonly section: string;
  readonly expected: readonly string[];
}

const sectionName = (section: string): string => {
  if (Str.includes(" ")(section)) {
    return section;
  }
  return `${quote(section)} section`;
};

const unexpectedMessage = (input: UnexpectedInput): string => {
  const section = sectionName(input.section);
  const key = quote(input.key.value);
  const [first] = input.expected;
  if (input.expected.length === ONLY_EXPECTED && Predicate.isNotUndefined(first)) {
    return `expected ${quote(first)} key for ${section} but got ${key}`;
  }
  if (Arr.isReadonlyArrayEmpty(input.expected)) {
    return `unexpected key ${key} for ${section}`;
  }
  return `unexpected key ${key} for ${section}. expected one of ${sortedQuotes(input.expected)}`;
};

export const unexpectedKey =
  (sink: Sink) =>
  (input: UnexpectedInput): void => {
    sink.error(input.key, unexpectedMessage(input));
  };
