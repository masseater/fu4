import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { lintText } from "@r_masseater/fu4";
import type { installAll, defineTool } from "@r_masseater/vpa";
import {
  Array as Arr,
  ConfigProvider,
  Effect,
  FileSystem,
  ManagedRuntime,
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

const reportedWithToken = Effect.fn(function* reportedWithToken(config: Fu4Config) {
  const queries: string[] = [];
  const fakeFetch: typeof globalThis.fetch = (input) => {
    queries.push(new Request(input).url);
    return Promise.resolve(new Response("", { status: NOT_FOUND_STATUS }));
  };
  const rules = yield* reported(config).pipe(
    Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({ env: { GH_TOKEN: "test-token" } }),
    ),
  );
  return { rules, queries };
});

const inServices =
  (body: Effect.Effect<void, Fu4Error | ToolError, ToolServices>) => (): Promise<void> =>
    services.runPromise(body);

test(
  "turns on only the audits of the chosen zizmor concerns",
  inServices(
    Effect.gen(function* chosenConcerns() {
      const references = zizmor({ concerns: ["references"] });
      const supplyChain = zizmor({ concerns: ["supply-chain"] });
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
      const config = zizmor();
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
      const rules = yield* reported(zizmor({ rules: { "unpinned-uses": { disable: true } } }));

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
  "runs actionlint and zizmor together in the recommended preset",
  inServices(
    Effect.gen(function* together() {
      const rules = yield* reported(recommended());

      expect(rules).toContain("actionlint/runner-label");
      expect(rules).toContain("zizmor/unpinned-uses");
    }),
  ),
);

test.each([
  { preset: "zizmor()", config: zizmor(), asks: false },
  { preset: "recommended()", config: recommended(), asks: false },
  { preset: "zizmor({ online: true })", config: zizmor({ online: true }), asks: true },
  {
    preset: "recommended({ zizmor: { online: true } })",
    config: recommended({ zizmor: { online: true } }),
    asks: true,
  },
])("queries GitHub only when online is true, as $preset does", ({ config, asks }) =>
  Effect.gen(function* asked() {
    const { rules, queries } = yield* reportedWithToken(config);

    expect(rules).toContain("zizmor/unpinned-uses");
    expect(Arr.isReadonlyArrayNonEmpty(queries)).toBe(asks);
  }).pipe(services.runPromise),
);

test(
  "forwards actionlint and zizmor options through recommended()",
  inServices(
    Effect.gen(function* forwardsOptions() {
      const rules = yield* reported(
        recommended({
          actionlint: { "self-hosted-runner": { labels: ["gpu"] } },
          zizmor: { rules: { "unpinned-uses": { disable: true } } },
        }),
      );

      expect(rules).not.toContain("actionlint/runner-label");
      expect(rules).not.toContain("zizmor/unpinned-uses");
    }),
  ),
);

test.each([
  {
    wrong: "an option that zizmor does not have",
    settings: { zizmor: { persnoa: "auditor" } },
    message: 'invalid zizmor settings: Expected no excess property\n  at ["persnoa"]',
  },
  {
    wrong: "a value that an option of zizmor does not take",
    settings: { zizmor: { online: "yes" } },
    message: 'invalid zizmor settings: Expected boolean\n  at ["online"]',
  },
  {
    wrong: "options of zizmor that are not an object",
    settings: { zizmor: "auditor" },
    message: "invalid zizmor settings: Expected object",
  },
  {
    wrong: "a config for an audit that takes none",
    settings: { zizmor: { rules: { "template-injection": { config: { policies: {} } } } } },
    message: "invalid zizmor settings: template-injection takes no config",
  },
  {
    wrong: "an option that actionlint does not have",
    settings: { actionlint: { labels: ["gpu"] } },
    message: 'invalid actionlint settings: Expected no excess property\n  at ["labels"]',
  },
  {
    wrong: "a value that an option of actionlint does not take",
    settings: { actionlint: { "self-hosted-runner": { labels: "gpu" } } },
    message: 'at ["self-hosted-runner"]["labels"]',
  },
  {
    wrong: "options of actionlint that are not an object",
    settings: { actionlint: ["gpu"] },
    message: "invalid actionlint settings: Expected object",
  },
  {
    wrong: "an option for the practices, which take none",
    settings: { practices: { persona: "auditor" } },
    message: 'invalid practices settings: Expected no excess property\n  at ["persona"]',
  },
  {
    wrong: "options of the practices that are not an object",
    settings: { practices: "auditor" },
    message: "invalid practices settings: Expected object",
  },
])("stops on $wrong", ({ settings, message }) =>
  Effect.gen(function* stopped() {
    const { plugins = {} } = recommended();
    const failure = yield* reported({
      plugins,
      rules: {
        "actionlint/syntax-check": "error",
        "zizmor/unpinned-uses": "error",
        "practices/default-value": "error",
      },
      settings,
    }).pipe(Effect.flip);

    expect(failure.message).toContain(message);
  }).pipe(services.runPromise),
);

test.each(["actionlint/syntax-check", "zizmor/unpinned-uses", "practices/default-value"])(
  "stops on options for %s, which takes none",
  (rule) =>
    Effect.gen(function* refused() {
      const { plugins = {} } = recommended();
      const failure = yield* reported({
        plugins,
        rules: { [rule]: ["error", { policies: {} }] },
      }).pipe(Effect.flip);

      expect(failure.message).toContain(
        'invalid rule options: Expected no excess property\n  at ["policies"]',
      );
    }).pipe(services.runPromise),
);
