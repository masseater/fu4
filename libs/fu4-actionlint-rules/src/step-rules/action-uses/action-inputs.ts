import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { ExecAction, NamedText } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, Record as Rec, String as Str } from "effect";

/** @hime5 fu4-actionlint-rules.action-uses.newline-with-indent */
const NEWLINE_WITH_INDENT = /\s*\r?\n\s*/gu;

/** @hime5 fu4-actionlint-rules.action-uses.trailing */
const TRAILING = /[. ]+$/u;

/** @hime5 fu4-actionlint-rules.action-uses.input-check */
export interface InputCheck {
  readonly uses: Text;
  readonly describe: string;
}

const deprecationNote = (message: string): string =>
  pipe(message, Str.replace(TRAILING, ""), Str.replaceAll(NEWLINE_WITH_INDENT, " "));

const suffixOf = (note: string): string => {
  if (Str.isEmpty(note)) {
    return "";
  }
  return `: ${note}`;
};

const namesOf = (inputs: readonly { readonly name: string }[]): readonly string[] =>
  pipe(
    inputs,
    Arr.map((input) => input.name),
  );

const checkGiven =
  (check: InputCheck, metadata: ActionMetadata) =>
  (id: string, { name }: NamedText): readonly Finding[] =>
    Option.match(Rec.get(metadata.inputs, id), {
      onNone: () => [
        {
          at: name,
          message: `input ${quote(name.value)} is not defined in action ${check.describe}. available inputs are ${sortedQuotes(namesOf(Rec.values(metadata.inputs)))}`,
        },
      ],
      onSome: ({ deprecated, deprecationMessage, required }) =>
        when(deprecated && !required, () => ({
          at: name,
          message: `avoid using deprecated input ${quote(name.value)} in action ${check.describe}${suffixOf(deprecationNote(deprecationMessage))}`,
        })),
    });

export const checkInputs =
  (check: InputCheck) =>
  (metadata: ActionMetadata, { inputs = {} }: ExecAction): readonly Finding[] => {
    const required = pipe(
      metadata.inputs,
      Rec.filter((input) => input.required),
    );
    const missing = pipe(
      required,
      Rec.filter((_input, id) => !Rec.has(inputs, id)),
    );
    return [
      ...pipe(
        Rec.toEntries(inputs),
        Arr.flatMap(([id, input]) => checkGiven(check, metadata)(id, input)),
      ),
      ...pipe(
        Rec.values(missing),
        Arr.map((input) => ({
          at: check.uses,
          message: `missing input ${quote(input.name)} which is required by action ${check.describe}. all required inputs are ${sortedQuotes(namesOf(Rec.values(required)))}`,
        })),
      ),
    ];
  };
