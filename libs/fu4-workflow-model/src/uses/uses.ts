import { quote } from "@r_masseater/fu4-rule-kit/text";
import { afterPrefix } from "@r_masseater/quinvaro";
import { Option, String as Str, pipe } from "effect";

/** @hime5 fu4-workflow-model.uses.local */
const LOCAL = "./";

/** @hime5 fu4-workflow-model.uses.self-repository */
const SELF_REPOSITORY = "$/";

export const localPath = (spec: string): Option.Option<string> =>
  Option.orElse(afterPrefix(LOCAL)(spec), () => afterPrefix(SELF_REPOSITORY)(spec));

export const selfReferenceProblem = (spec: string): Option.Option<string> =>
  pipe(
    afterPrefix(SELF_REPOSITORY)(spec),
    Option.filter(Str.includes("@")),
    Option.map(
      () =>
        `self repository reference ${quote(spec)} must not include @{ref}. "$/" always resolves to the commit of the running workflow. see https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsuses`,
    ),
  );
