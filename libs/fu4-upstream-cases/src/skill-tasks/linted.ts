import { fu4 } from "@r_masseater/fu4";
import type { mergeOutcomes } from "@r_masseater/vpa";
import { checkTool } from "@r_masseater/vpa/run";
import { ConfigProvider, Effect } from "effect";
import { FetchHttpClient } from "effect/http";

/** @hime5 fu4-upstream-cases.skill-tasks.not-found */
const NOT_FOUND = 404;

/** @hime5 fu4-upstream-cases.skill-tasks.with-token */
const WITH_TOKEN = ConfigProvider.fromEnv({ env: { GH_TOKEN: "test-token" } });

/**
 * @hime5 fu4-upstream-cases.skill-tasks.linted
 * @internal
 */
export interface Linted {
  readonly found: readonly ReturnType<typeof mergeOutcomes>["findings"][number][];
  readonly queried: readonly string[];
}

/** @internal */
export const lintedIn = Effect.fn(function* lintedIn(root: string) {
  const queried: string[] = [];
  const fakeFetch: typeof globalThis.fetch = (input) => {
    queried.push(new Request(input).url);
    return Promise.resolve(new Response("", { status: NOT_FOUND }));
  };
  const { findings } = yield* checkTool(fu4(), root).pipe(
    Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
    Effect.provideService(ConfigProvider.ConfigProvider, WITH_TOKEN),
  );
  return { found: findings, queried } satisfies Linted;
});
