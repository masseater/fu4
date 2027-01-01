import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { Lookup } from "@r_masseater/fu4-github-client/model";
import { declarations } from "@r_masseater/fu4-github-client/pinned";
import { YAML_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext, Source, YamlNode } from "@r_masseater/fu4-rule-kit/engine";
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { isNull, lowerKey, pairsOf, readYaml, valueAt } from "@r_masseater/fu4-rule-kit/yaml";
import type { Pair } from "@r_masseater/fu4-rule-kit/yaml";
import { Array as Arr, Effect, Option, Record as Rec, Result, String as Str, pipe } from "effect";

import { joinPath } from "./local-actions.ts";
import { namedFreely } from "./popular.ts";
import { EMPTY_ACTION } from "./types.ts";
import type { ActionInput, ActionMetadata } from "./types.ts";

/** @hime5 fu4-workflow-model.action.truth */
const TRUE = "true";

/** @hime5 fu4-workflow-model.action.container */
const CONTAINER = "docker";

/** @hime5 fu4-workflow-model.action.container-inputs */
const CONTAINER_INPUTS: readonly string[] = ["args", "entrypoint"];

/** @hime5 fu4-workflow-model.action.section */
type Section = Result.Result<readonly Pair[], string>;

const sectionAt =
  (root: YamlNode) =>
  (key: string): Section =>
    pipe(
      valueAt(key)(root),
      Option.filter((node) => !isNull(node)),
      Option.match({
        onNone: (): Section => Result.succeed([]),
        onSome: (node) =>
          pipe(
            Result.succeed(pairsOf(node)),
            Result.filterOrFail(
              () => node.kind === YAML_KIND.mapping,
              () => `${quote(key)} is not a mapping`,
            ),
          ),
      }),
    );

const optionalInput = (name: string): ActionInput => ({
  name,
  required: false,
  deprecated: false,
  deprecationMessage: "",
});

const inputOf = ({ key, value }: Pair): readonly [string, ActionInput] => [
  lowerKey(key),
  {
    ...optionalInput(key.value),
    required:
      Option.exists(valueAt("required")(value), (node) => Str.toLowerCase(node.value) === TRUE) &&
      !Option.exists(valueAt("default")(value), (node) => !isNull(node)),
  },
];

const isContainer = (root: YamlNode): boolean =>
  pipe(
    valueAt("runs")(root),
    Option.flatMap(valueAt("using")),
    Option.exists(({ value }) => Str.toLowerCase(value) === CONTAINER),
  );

const alwaysTaken = (root: YamlNode): Readonly<Record<string, ActionInput>> =>
  Rec.fromEntries(
    pipe(
      CONTAINER_INPUTS,
      Arr.filter(() => isContainer(root)),
      Arr.map((name) => [name, optionalInput(name)] as const),
    ),
  );

/** @hime5 fu4-workflow-model.action.sections */
interface Sections {
  readonly always: ActionMetadata["inputs"];
  readonly inputs: readonly Pair[];
  readonly outputs: readonly Pair[];
}

const metadataOf = ({ always, inputs, outputs }: Sections): ActionMetadata => ({
  ...EMPTY_ACTION,
  inputs: { ...always, ...Rec.fromEntries(pipe(inputs, Arr.map(inputOf))) },
  outputs: Rec.fromIterableWith(outputs, ({ key }) => [lowerKey(key), key.value]),
});

const declared = readYaml((source: Source): Result.Result<ActionMetadata, string> =>
  pipe(
    Option.fromNullishOr(source.yaml),
    Option.filter((root) => root.kind === YAML_KIND.mapping),
    Result.fromOption(() => "the file is not a mapping"),
    Result.flatMap((root) => {
      const section = sectionAt(root);
      return Result.all({
        always: Result.succeed(alwaysTaken(root)),
        inputs: section("inputs"),
        outputs: section("outputs"),
      });
    }),
    Result.map(metadataOf),
  ),
);

const actionsAt = declarations({
  kind: "action",
  filesIn: (path) => [joinPath(path)("action.yml"), joinPath(path)("action.yaml")],
  read: declared,
});

export const pinnedActions =
  (parseYaml: RuleContext["parseYaml"]) =>
  (specs: readonly string[]): GitHubEffect<Lookup<ActionMetadata>> =>
    Effect.map(
      actionsAt(parseYaml)(specs),
      (found) => (spec) =>
        Option.map(found(spec), (metadata) => ({ ...metadata, ...namedFreely(spec) })),
    );
