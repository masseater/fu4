import { selects } from "@r_masseater/quinvaro/glob";
import { Array as Arr, Option, pipe } from "effect";

import { INPUT_KIND } from "#/config/index.ts";
import type { InputKind } from "#/config/index.ts";

/** @hime5 fu4.kind.kind-of-place */
type KindOfPlace = readonly [InputKind, (path: string) => boolean];

/** @hime5 fu4.kind.places */
const PLACES: readonly KindOfPlace[] = [
  [INPUT_KIND.dependabot, selects([".github/dependabot.yml", ".github/dependabot.yaml"])],
  [INPUT_KIND["pre-commit"], selects([".pre-commit-config.yaml", ".pre-commit-hooks.yaml"])],
  [INPUT_KIND.workflow, selects(["**/.github/workflows/*.yml", "**/.github/workflows/*.yaml"])],
  [INPUT_KIND.action, selects(["**/action.yml", "**/action.yaml"])],
];

export const kindOf = (path: string): Option.Option<InputKind> =>
  pipe(
    PLACES,
    Arr.findFirst(([, covers]) => covers(path)),
    Option.map(([kind]) => kind),
  );
