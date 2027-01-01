import { String as Str, pipe } from "effect";

/** @hime5 fu4-rules.test.messages.unread-by-zizmor */
export const UNREAD_BY_ZIZMOR = "the zizmor audits cannot read this file: ";

/** @hime5 fu4-rules.test.messages.docs */
export const DOCS = / \(https:\/\/[^\s)]+\)$/u;

/** @hime5 fu4-rules.test.messages.label-hint */
const LABEL_HINT =
  "if it is a custom label for self-hosted runner, set list of labels in actionlint.yaml config file";

export const withoutLabelHint = (expected: string): string =>
  pipe(
    expected,
    Str.replaceAll(`. ${LABEL_HINT}`, ""),
    Str.replaceAll(String.raw`\. ${Str.replaceAll(".", String.raw`\.`)(LABEL_HINT)}`, ""),
  );
