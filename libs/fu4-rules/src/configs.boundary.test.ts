import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintText } from "@r_masseater/fu4";
import type { installAll, defineTool } from "@r_masseater/vpa";
import {
  Array as Arr,
  ConfigProvider,
  Effect,
  FileSystem,
  ManagedRuntime,
  Option,
  Record as Rec,
  pipe,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { afterAll, expect, test } from "vite-plus/test";

import type { Fu4Config } from "#/fu4.ts";

import { actionlint, recommended, zizmor } from "./configs.ts";

type Fu4Error = Effect.Error<ReturnType<typeof lintText>>;

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4-rules.test.configs.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 fu4-rules.test.configs.unpinned-workflow */
const UNPINNED =
  "name: ci\non: push\npermissions: {}\njobs:\n  test:\n    name: test\n    runs-on: gpu\n    steps:\n      - uses: actions/checkout@v4\n";

/** @hime5 fu4-rules.test.configs.not-found-status */
const NOT_FOUND_STATUS = 404;

const ruleNames = (config: Fu4Config): readonly string[] => Rec.keys(config.rules ?? {});

const reported = Effect.fn(function* reported(config: Fu4Config) {
  const fileSystem = yield* FileSystem.FileSystem;
  const root = yield* fileSystem.makeTempDirectory({ prefix: "fu4-rules-" });
  const found = yield* lintText({ root, path: ".github/workflows/ci.yml", text: UNPINNED, config });
  return pipe(
    found,
    Arr.map((each) => each.rule),
    Arr.dedupe,
  );
});

const inServices =
  (body: Effect.Effect<void, Fu4Error | ToolError, ToolServices>) => (): Promise<void> =>
    services.runPromise(body);

test(
  "turns on only the audits of the chosen zizmor concerns",
  inServices(
    Effect.gen(function* chosenConcerns() {
      const references = zizmor({ concerns: ["references"], online: false });
      const supplyChain = zizmor({ concerns: ["supply-chain"], online: false });
      const fromReferences = yield* reported(references);
      const fromSupplyChain = yield* reported(supplyChain);

      expect(ruleNames(references)).toStrictEqual([
        "zizmor/impostor-commit",
        "zizmor/ref-confusion",
        "zizmor/ref-version-mismatch",
        "zizmor/stale-action-refs",
        "zizmor/known-vulnerable-actions",
      ]);
      expect(fromReferences).toStrictEqual([]);
      expect(fromSupplyChain).toStrictEqual(["zizmor/unpinned-uses"]);
    }),
  ),
);

test(
  "turns on every zizmor audit by default",
  inServices(
    Effect.gen(function* everyConcern() {
      const config = zizmor({ online: false });
      const rules = yield* reported(config);

      expect(ruleNames(config)).toContain("zizmor/unpinned-uses");
      expect(ruleNames(config)).toContain("zizmor/template-injection");
      expect(rules).toStrictEqual(["zizmor/artipacked", "zizmor/unpinned-uses"]);
    }),
  ),
);

test(
  "passes zizmor options to the audits as settings",
  inServices(
    Effect.gen(function* zizmorSettings() {
      const rules = yield* reported(
        zizmor({ online: false, rules: { "unpinned-uses": { disable: true } } }),
      );

      expect(rules).not.toContain("zizmor/unpinned-uses");
    }),
  ),
);

test(
  "passes actionlint options to the rules as settings",
  inServices(
    Effect.gen(function* actionlintSettings() {
      const plain = yield* reported(actionlint());
      const labelled = yield* reported(actionlint({ "self-hosted-runner": { labels: ["gpu"] } }));

      expect(plain).toContain("actionlint/runner-label");
      expect(labelled).not.toContain("actionlint/runner-label");
    }),
  ),
);

test(
  "runs actionlint and zizmor together in the recommended preset offline by default",
  inServices(
    Effect.gen(function* together() {
      const calls: string[] = [];
      const fakeFetch: typeof globalThis.fetch = (input) => {
        calls.push(new Request(input).url);
        return Promise.resolve(new Response("", { status: NOT_FOUND_STATUS }));
      };
      const config = recommended();
      const rules = yield* reported(config).pipe(
        Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({ env: { GH_TOKEN: "test-token" } }),
        ),
      );

      expect(Rec.get(config.settings ?? {}, "zizmor")).toStrictEqual(
        Option.some({ online: false }),
      );
      expect(rules).toContain("actionlint/runner-label");
      expect(rules).toContain("zizmor/unpinned-uses");
      expect(calls).toStrictEqual([]);
    }),
  ),
);

test(
  "forwards actionlint and zizmor options through recommended() including online: true",
  inServices(
    Effect.gen(function* forwardsOptions() {
      const calls: string[] = [];
      const fakeFetch: typeof globalThis.fetch = (input) => {
        calls.push(new Request(input).url);
        return Promise.resolve(new Response("", { status: NOT_FOUND_STATUS }));
      };
      const config = recommended({
        actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
        zizmor: { online: true, rules: { "unpinned-uses": { disable: true } } },
      });
      const rules = yield* reported(config).pipe(
        Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({ env: { GH_TOKEN: "test-token" } }),
        ),
      );

      expect(Rec.get(config.settings ?? {}, "zizmor")).toStrictEqual(
        Option.some({
          online: true,
          rules: { "unpinned-uses": { disable: true } },
        }),
      );
      expect(rules).not.toContain("actionlint/runner-label");
      expect(rules).not.toContain("zizmor/unpinned-uses");
      expect(Arr.isReadonlyArrayNonEmpty(calls)).toBe(true);
    }),
  ),
);
