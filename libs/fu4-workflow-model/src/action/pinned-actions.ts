import type { GitHubEffect } from "@r_masseater/fu4-github-client/github";
import type { Lookup } from "@r_masseater/fu4-github-client/lookups";
import { declarations } from "@r_masseater/fu4-github-client/pinned";
import { INPUT_KIND } from "@r_masseater/fu4-rule-kit/engine";
import type { RuleContext } from "@r_masseater/fu4-rule-kit/engine";
import { Effect, Option } from "effect";

import { joinPath } from "./local-actions.ts";
import { pinnedMetadata } from "./pinned-metadata.ts";
import { namedFreely } from "./popular.ts";
import type { ActionMetadata } from "./types.ts";

const actionsAt = declarations({
  kind: INPUT_KIND.action,
  filesIn: (path) => [joinPath(path)("action.yml"), joinPath(path)("action.yaml")],
  read: pinnedMetadata,
});

export const pinnedActions =
  (parseYaml: RuleContext["parseYaml"]) =>
  (specs: readonly string[]): GitHubEffect<Lookup<ActionMetadata>> =>
    Effect.map(
      actionsAt(parseYaml)(specs),
      (found) => (spec) =>
        Option.map(found(spec), (metadata) => ({ ...metadata, ...namedFreely(spec) })),
    );
