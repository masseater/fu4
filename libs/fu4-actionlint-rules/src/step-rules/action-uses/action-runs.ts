import data from "@r_masseater/fu4-github-data/github/action.json" with { type: "json" };
import { quote } from "@r_masseater/fu4-rule-kit/text";
import { DOCKER_PREFIX } from "@r_masseater/fu4-rule-kit/uses";
import { RUNS_KIND } from "@r_masseater/fu4-workflow-model/action";
import type { ActionRuns, LocalAction } from "@r_masseater/fu4-workflow-model/action";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import { baseName } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Order, pipe, Record as Rec, String as Str } from "effect";

/** @hime5 fu4-actionlint-rules.action-uses.docs-url */
export const DOCS =
  "https://docs.github.com/en/actions/creating-actions/metadata-syntax-for-github-actions";

/** @hime5 fu4-actionlint-rules.action-uses.runtimes */
const RUNTIMES: readonly string[] = data.runtimes;

/** @hime5 fu4-actionlint-rules.action-uses.registries */
const REGISTRIES: readonly string[] = [
  DOCKER_PREFIX,
  "gcr.io/",
  "pkg.dev/",
  "ghcr.io/",
  "docker.io/",
];

/** @hime5 fu4-actionlint-rules.action-uses.dockerfile */
const DOCKERFILE = "Dockerfile";

type Prop = keyof ActionRuns;

/** @hime5 fu4-actionlint-rules.action-uses.runtime-kinds */
const KIND = { javascript: "JavaScript", composite: "Composite", docker: "Docker" } as const;

type Kind = (typeof KIND)[keyof typeof KIND];

/** @hime5 fu4-actionlint-rules.action-uses.props */
const PROPS: readonly (readonly [string, Prop, Kind])[] = [
  ["main", "main", KIND.javascript],
  ["pre", "pre", KIND.javascript],
  ["pre-if", "preIf", KIND.javascript],
  ["post", "post", KIND.javascript],
  ["post-if", "postIf", KIND.javascript],
  ["steps", "steps", KIND.composite],
  ["image", "image", KIND.docker],
  ["pre-entrypoint", "preEntrypoint", KIND.docker],
  ["entrypoint", "entrypoint", KIND.docker],
  ["post-entrypoint", "postEntrypoint", KIND.docker],
  ["args", "args", KIND.docker],
  ["env", "env", KIND.docker],
];

/** @hime5 fu4-actionlint-rules.action-uses.local */
export interface Local {
  readonly action: LocalAction;
  readonly uses: Text;
}

/** @hime5 fu4-actionlint-rules.action-uses.after-and */
const AFTER_AND = 1;

/** @hime5 fu4-actionlint-rules.action-uses.no-steps */
const NO_STEPS = 0;

const listed = (rest: readonly string[], last: string): string => {
  if (Arr.isReadonlyArrayEmpty(rest)) {
    return last;
  }
  return `${Arr.join(rest, ", ")}, and ${last}`;
};

export const runtimes = (): string => {
  const quoted = pipe(
    Arr.sort([RUNS_KIND.composite, RUNS_KIND.docker, ...RUNTIMES], Order.String),
    Arr.map(quote),
  );
  return Option.match(Arr.last(quoted), {
    onNone: () => "",
    onSome: (last) => listed(Arr.dropRight(quoted, AFTER_AND), last),
  });
};

const isSet = (runs: ActionRuns, prop: Prop): boolean => {
  const value = runs[prop];
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    return Str.isNonEmpty(value);
  }
  return Option.exists(value, (count) => count > NO_STEPS);
};

const name = (local: Local): string => quote(local.action.metadata.name);

const dir = (local: Local): string => quote(local.action.directory);

const describeRuns = (local: Local, kind: Kind): string =>
  `in "runs" section because ${name(local)} is a ${kind} action. the action is defined at ${dir(local)}`;

const missingProp = (local: Local, prop: string, kind: Kind): Finding => ({
  at: local.uses,
  message: `${quote(prop)} is required ${describeRuns(local, kind)}`,
});

const invalidProps = (local: Local, kind: Kind): readonly Finding[] =>
  pipe(
    PROPS,
    Arr.filter(([, key, owner]) => owner !== kind && isSet(local.action.metadata.runs, key)),
    Arr.map(([prop]) => ({
      at: local.uses,
      message: `${quote(prop)} is not allowed ${describeRuns(local, kind)}`,
    })),
  );

const missingFile = (local: Local, file: string, prop: string): readonly Finding[] =>
  when(Str.isNonEmpty(file) && !local.action.hasFile(file), () => ({
    at: local.uses,
    message: `file ${quote(file)} does not exist in ${dir(local)}. it is specified at ${quote(prop)} key in "runs" section in ${name(local)} action`,
  }));

const isOnRegistry = (image: string): boolean =>
  pipe(
    REGISTRIES,
    Arr.some((prefix) => Str.startsWith(prefix)(image)),
  );

const checkImage = (local: Local, image: string): readonly Finding[] => {
  if (Str.isEmpty(image)) {
    return [missingProp(local, "image", KIND.docker)];
  }
  if (isOnRegistry(image)) {
    return [];
  }
  return [
    ...missingFile(local, image, "image"),
    ...when(baseName(image) !== DOCKERFILE, () => ({
      at: local.uses,
      message: `the local file ${quote(image)} referenced from "image" key must be named "Dockerfile" in ${name(local)} action. the action is defined at ${dir(local)}`,
    })),
  ];
};

const checkDocker = (local: Local): readonly Finding[] => {
  const { runs } = local.action.metadata;
  return [
    ...checkImage(local, runs.image),
    ...missingFile(local, runs.preEntrypoint, "pre-entrypoint"),
    ...missingFile(local, runs.entrypoint, "entrypoint"),
    ...missingFile(local, runs.postEntrypoint, "post-entrypoint"),
    ...invalidProps(local, KIND.docker),
  ];
};

const checkComposite = (local: Local): readonly Finding[] => [
  ...when(Option.isNone(local.action.metadata.runs.steps), () =>
    missingProp(local, "steps", KIND.composite),
  ),
  ...invalidProps(local, KIND.composite),
];

const checkHook =
  (local: Local) =>
  (file: string, condition: string, prop: string): readonly Finding[] => [
    ...missingFile(local, file, prop),
    ...when(Str.isEmpty(file) && Str.isNonEmpty(condition), () => ({
      at: local.uses,
      message: `"${prop}" is required when "${prop}-if" is specified in "runs" section in ${name(local)} action. the action is defined at ${dir(local)}`,
    })),
  ];

const checkJavaScript = (local: Local): readonly Finding[] => {
  const { runs } = local.action.metadata;
  return [
    ...when(Str.isEmpty(runs.main), () => missingProp(local, "main", KIND.javascript)),
    ...missingFile(local, runs.main, "main"),
    ...checkHook(local)(runs.pre, runs.preIf, "pre"),
    ...checkHook(local)(runs.post, runs.postIf, "post"),
    ...invalidProps(local, KIND.javascript),
  ];
};

const checkUnknownRunner = (local: Local, using: string): readonly Finding[] => {
  const unknown: Finding = {
    at: local.uses,
    message: `invalid runner name ${quote(using)} at runs.using in ${name(local)} action defined at ${dir(local)}. valid runners are ${runtimes()}. see ${DOCS}#runs`,
  };
  if (Str.startsWith("node")(using)) {
    return [unknown, ...checkJavaScript(local)];
  }
  return [unknown];
};

/** @hime5 fu4-actionlint-rules.action-uses.runners */
const RUNNERS: Readonly<Record<string, (local: Local) => readonly Finding[]>> = {
  ...Rec.fromIterableWith(RUNTIMES, (runtime) => [runtime, checkJavaScript]),
  docker: checkDocker,
  composite: checkComposite,
};

export const checkRuns = (local: Local): readonly Finding[] => {
  const { using } = local.action.metadata.runs;
  if (Str.isEmpty(using)) {
    return [
      {
        at: local.uses,
        message: `"runs.using" is missing in local action ${name(local)} defined at ${dir(local)}`,
      },
    ];
  }
  return Option.match(Rec.get(RUNNERS, using), {
    onNone: () => checkUnknownRunner(local, using),
    onSome: (check) => check(local),
  });
};
