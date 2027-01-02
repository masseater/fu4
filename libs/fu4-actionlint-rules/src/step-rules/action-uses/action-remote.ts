import type { Lookup } from "@r_masseater/fu4-github-client/lookups";
import { quote, splitOnce } from "@r_masseater/fu4-rule-kit/text";
import { DOCKER_PREFIX } from "@r_masseater/fu4-rule-kit/uses";
import { isOutdated } from "@r_masseater/fu4-workflow-model/action";
import type { ActionMetadata } from "@r_masseater/fu4-workflow-model/action";
import type { Text } from "@r_masseater/fu4-workflow-model/places";
import { when } from "@r_masseater/fu4-workflow-model/visiting";
import type { Finding } from "@r_masseater/fu4-workflow-model/visiting";
import type { ExecAction } from "@r_masseater/fu4-workflow-model/workflow-tree";
import { Array as Arr, Option, pipe, String as Str } from "effect";

import { checkInputs } from "./action-inputs.ts";

const invalidFormat =
  (uses: Text) =>
  (why: string): Finding => ({
    at: uses,
    message: `specifying action ${quote(uses.value)} in invalid format because ${why}. available formats are "{owner}/{repo}@{ref}" or "{owner}/{repo}/{path}@{ref}"`,
  });

const repoOf = (rest: string): string =>
  pipe(
    Str.split("/")(rest),
    Arr.head,
    Option.getOrElse(() => ""),
  );

const ownedProblem = (path: string, reference: string): Option.Option<string> =>
  Option.match(splitOnce(path, "/"), {
    onNone: () => Option.some("owner is missing"),
    onSome: ([owner, rest]) =>
      Option.liftPredicate(
        "owner and repo and ref should not be empty",
        () => Str.isEmpty(owner) || Str.isEmpty(repoOf(rest)) || Str.isEmpty(reference),
      ),
  });

const formatProblem = (spec: string): Option.Option<string> =>
  Option.match(splitOnce(spec, "@"), {
    onNone: () => Option.some("ref is missing"),
    onSome: ([path, reference]) => ownedProblem(path, reference),
  });

const unknownAction = (uses: Text): readonly Finding[] =>
  when(isOutdated(uses.value), () => ({
    at: uses,
    message: `the runner of ${quote(uses.value)} action is too old to run on GitHub Actions. update the action's version to fix this issue`,
  }));

const checkKnown =
  (uses: Text, exec: ExecAction) =>
  (metadata: ActionMetadata): readonly Finding[] => {
    if (metadata.skipInputs) {
      return [];
    }
    return checkInputs({ uses, describe: quote(uses.value) })(metadata, exec);
  };

export const checkRepo =
  (actions: Lookup<ActionMetadata>) =>
  (uses: Text, exec: ExecAction): readonly Finding[] => [
    ...pipe(formatProblem(uses.value), Option.map(invalidFormat(uses)), Option.toArray),
    ...Option.match(actions(uses.value), {
      onNone: () => unknownAction(uses),
      onSome: checkKnown(uses, exec),
    }),
  ];

export const isDocker = (spec: string): boolean => Str.startsWith(DOCKER_PREFIX)(spec);

export const checkDocker = (uses: Text): readonly Finding[] =>
  pipe(
    splitOnce(Str.slice(DOCKER_PREFIX.length)(uses.value), ":"),
    Option.filter(([, tag]) => Str.isEmpty(tag)),
    Option.map(([image]) => ({
      at: uses,
      message: `tag of Docker action should not be empty: ${quote(`${DOCKER_PREFIX}${image}`)}`,
    })),
    Option.toArray,
  );
