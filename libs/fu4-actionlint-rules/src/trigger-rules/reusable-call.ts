import { quote, sortedQuotes } from "@r_masseater/fu4-rule-kit/text";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import type { ReusableMetadata } from "@r_masseater/fu4-workflow-model/reusable";
import type { Check } from "@r_masseater/fu4-workflow-model/visiting";
import type { WorkflowCall } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, pipe, Record as Rec } from "effect";

/** @hime5 fu4-actionlint-rules.trigger-rules.section */
interface Section {
  readonly kind: "input" | "secret";
  readonly declared: ReusableMetadata["secrets"];
  readonly given: WorkflowCall["inputs"];
}

/** @hime5 fu4-actionlint-rules.trigger-rules.only-event */
const ONLY_EVENT = 1;

const note = (kind: string, names: readonly string[]): string => {
  if (Arr.isReadonlyArrayEmpty(names)) {
    return `no ${kind} is defined`;
  }
  if (names.length === ONLY_EVENT) {
    return `defined ${kind} is ${sortedQuotes(names)}`;
  }
  return `defined ${kind}s are ${sortedQuotes(names)}`;
};

const checkSection =
  (uses: Text): Check<Section> =>
  ({ kind, declared, given: passed }) => {
    const spec = quote(uses.value);
    const names = pipe(
      Rec.values(declared),
      Arr.map(({ name }) => name),
    );
    const missing = pipe(
      declared,
      Rec.filter(({ required }, id) => required && !Rec.has(passed, id)),
    );
    const unknown = pipe(
      passed,
      Rec.filter((_value, id) => !Rec.has(declared, id)),
    );
    return [
      ...pipe(
        Rec.values(missing),
        Arr.map(({ name }) => ({
          at: uses,
          message: `${kind} ${quote(name)} is required by ${spec} reusable workflow`,
        })),
      ),
      ...pipe(
        Rec.values(unknown),
        Arr.map(({ name }) => ({
          at: name,
          message: `${kind} ${quote(name.value)} is not defined in ${spec} reusable workflow. ${note(kind, names)}`,
        })),
      ),
    ];
  };

const secretsOf = (call: WorkflowCall, { secrets }: ReusableMetadata): readonly Section[] => {
  if (call.inheritSecrets) {
    return [];
  }
  return [{ kind: "secret", declared: secrets, given: call.secrets }];
};

export const checkReusableCall =
  (uses: Text, call: WorkflowCall): Check<ReusableMetadata> =>
  (metadata) =>
    pipe(
      [
        { kind: "input", declared: metadata.inputs, given: call.inputs } as const,
        ...secretsOf(call, metadata),
      ],
      Arr.flatMap(checkSection(uses)),
    );
