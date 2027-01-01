import { afterPrefix } from "@r_masseater/quinvaro";
import { Option, String as Str } from "effect";

import { quote } from "#/text/index.ts";

/** @hime5 fu4-rule-kit.uses.local */
const LOCAL = "./";

/** @hime5 fu4-rule-kit.uses.self-repository */
const SELF_REPOSITORY = "$/";

/** @hime5 fu4-rule-kit.uses.commit */
export const COMMIT = /^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/u;

export const localPath = (spec: string): Option.Option<string> =>
  Option.orElse(afterPrefix(LOCAL)(spec), () => afterPrefix(SELF_REPOSITORY)(spec));

export const isSelfReferenceWithRef = (spec: string): boolean =>
  Option.exists(afterPrefix(SELF_REPOSITORY)(spec), Str.includes("@"));

export const selfReferenceError = (spec: string): string =>
  `self repository reference ${quote(spec)} must not include @{ref}. "$/" always resolves to the commit of the running workflow. see https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsuses`;
