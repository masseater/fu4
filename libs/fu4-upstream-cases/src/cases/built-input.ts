import { defineRule, fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import { Array as Arr, Effect, Option } from "effect";

type RuleContext = Parameters<Parameters<typeof defineRule>[0]["check"]>[0];

/** @hime5 fu4-upstream-cases.cases.lintable */
interface Lintable {
  readonly path: string;
  readonly text: string;
}

/** @internal */
export const builtFrom = Effect.fn(function* builtFrom<Built>(
  { path, text }: Lintable,
  build: (context: RuleContext) => Option.Option<Built>,
) {
  const built: Built[] = [];
  const capture = defineRule({
    meta: { description: "Keeps what is built from the file", kinds: ["workflow", "action"] },
    check: (context) => {
      built.push(...Option.toArray(build(context)));
    },
  });
  yield* lintFiles(fu4(), {
    files: { [path]: text },
    settings: {
      plugins: { capture: { rules: { capture } } },
      rules: { "capture/capture": "error" },
    },
  });
  return Arr.head(built);
});
