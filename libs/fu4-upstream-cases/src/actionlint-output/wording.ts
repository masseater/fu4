import { String as Str, pipe } from "effect";

/** @hime5 fu4-upstream-cases.actionlint-output.label-hint */
const LABEL_HINT =
  "if it is a custom label for self-hosted runner, set list of labels in actionlint.yaml config file";

/** @internal */
export const withoutLabelHint = (expected: string): string =>
  pipe(
    expected,
    Str.replaceAll(`. ${LABEL_HINT}`, ""),
    Str.replaceAll(String.raw`\. ${Str.replaceAll(".", String.raw`\.`)(LABEL_HINT)}`, ""),
  );

/** @hime5 fu4-upstream-cases.actionlint-output.config-name */
const CONFIG_NAME = "the fu4 section of vite.config.ts";

/** @hime5 fu4-upstream-cases.actionlint-output.docs */
const DOCS = / \(https:\/\/[^\s)]+\)$/u;

/** @hime5 fu4-upstream-cases.actionlint-output.diagnostic */
interface Diagnostic {
  readonly message: string;
  readonly rule: string;
}

export const withoutDocs: (message: string) => string = Str.replace(DOCS, "");

/** @internal */
export const asActionlintWrites = ({ message, rule }: Diagnostic): string =>
  pipe(
    withoutDocs(message),
    Str.replaceAll(`variables in ${CONFIG_NAME} are`, "variables in actionlint.yaml are"),
    Str.replaceAll(`is empty in ${CONFIG_NAME}.`, "is empty in actionlint.yaml."),
    (written) => `${written} [${Str.replace("actionlint/", "")(rule)}]`,
  );
