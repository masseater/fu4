import { selects } from "@r_masseater/quinvaro/glob";
import { Array as Arr, Option, pipe } from "effect";

import { INPUT_KIND } from "#/config/index.ts";
import type { InputKind } from "#/config/index.ts";

/** @hime5 fu4.kind.place */
type Place = readonly [InputKind, readonly string[]];

/** @hime5 fu4.kind.places */
const PLACES: readonly Place[] = [
  [INPUT_KIND.dependabot, [".github/dependabot.yml", ".github/dependabot.yaml"]],
  [INPUT_KIND["pre-commit"], [".pre-commit-config.yaml", ".pre-commit-hooks.yaml"]],
  [INPUT_KIND.workflow, [".github/workflows/*.yml", ".github/workflows/*.yaml"]],
  [INPUT_KIND.action, ["**/action.yml", "**/action.yaml"]],
];

/** @hime5 fu4.kind.linted-files */
export const LINTED_FILES: readonly string[] = pipe(
  PLACES,
  Arr.flatMap(([, globs]) => globs),
);

/** @hime5 fu4.kind.covered-kinds */
const KINDS = pipe(
  PLACES,
  Arr.map(([kind, globs]) => ({ kind, covers: selects(globs) })),
);

export const kindOf = (path: string): InputKind =>
  pipe(
    KINDS,
    Arr.findFirst(({ covers }) => covers(path)),
    Option.map(({ kind }) => kind),
    Option.getOrThrowWith(() => new Error(`fu4 knows no kind for ${path}`)),
  );
