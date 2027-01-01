import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import type { Fu4Config } from "@r_masseater/fu4-rule-kit/engine";
import { zizmorWith } from "@r_masseater/fu4-zizmor-audits/plugin";
import type { defineTool, installAll } from "@r_masseater/vpa";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  ConfigProvider,
  Effect,
  ManagedRuntime,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { afterAll, expect, test } from "vite-plus/test";

import { actionlint, recommended, zizmor } from "./configs.ts";

type Fu4Error = Effect.Error<ReturnType<typeof lintFiles>>;

type ToolError = Effect.Error<typeof installAll>;

type ToolServices = Effect.Services<
  ReturnType<NonNullable<Parameters<typeof defineTool>[0]["check"]>>
>;

/** @hime5 fu4-rules.test.configs.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

const workflow = (runner: string, uses: string, name = "test"): string =>
  `name: ci\non: push\npermissions: {}\njobs:\n  test:\n    name: ${name}\n    runs-on: ${runner}\n    steps:\n      - uses: ${uses}\n`;

/** @hime5 fu4-rules.test.configs.unpinned-workflow */
const UNPINNED = workflow("gpu", "actions/checkout@v4");

/** @hime5 fu4-rules.test.configs.named-by-variable */
const NAMED_BY_VARIABLE = `\${{ vars.DEPLOY }}`;

/** @hime5 fu4-rules.test.configs.ci */
const CI = ".github/workflows/ci.yml";

/** @hime5 fu4-rules.test.configs.not-found-status */
const NOT_FOUND_STATUS = 404;

/** @hime5 fu4-rules.test.configs.plugins */
const PLUGINS = recommended().plugins ?? {};

const ruleNames = (config: Fu4Config): readonly string[] => Rec.keys(config.rules ?? {});

/** @hime5 fu4-rules.test.configs.written */
interface Written {
  readonly path?: string;
  readonly text?: string;
}

const linted = Effect.fn(function* linted(
  config: Fu4Config,
  { path = CI, text = UNPINNED }: Written = {},
) {
  return yield* lintFiles(fu4(), { files: { [path]: text }, settings: config });
});

const reported = Effect.fn(function* reported(config: Fu4Config, written?: Written) {
  const found = yield* linted(config, written);
  return pipe(
    found,
    Arr.map((each) => each.rule),
    Arr.dedupe,
  );
});

const queriesOf = Effect.fn(function* queriesOf(config: Fu4Config) {
  const queries: string[] = [];
  const fakeFetch: typeof globalThis.fetch = (input) => {
    queries.push(new Request(input).url);
    return Promise.resolve(new Response("", { status: NOT_FOUND_STATUS }));
  };
  yield* reported(config).pipe(
    Effect.provideService(FetchHttpClient.Fetch, fakeFetch),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({ env: { GH_TOKEN: "test-token" } }),
    ),
    Effect.exit,
  );
  return queries;
});

const inServices =
  (body: Effect.Effect<void, Fu4Error | ToolError, ToolServices>) => (): Promise<void> =>
    services.runPromise(body);

/** @hime5 fu4-rules.test.configs.online-audits */
const ONLINE = [
  "zizmor/impostor-commit",
  "zizmor/ref-confusion",
  "zizmor/ref-version-mismatch",
  "zizmor/stale-action-refs",
  "zizmor/known-vulnerable-actions",
];

/** @hime5 fu4-rules.test.configs.forbidden */
const FORBIDDEN = "zizmor/forbidden-uses";

/** @hime5 fu4-rules.test.configs.checkout-denied */
const CHECKOUT_DENIED = { "forbidden-uses": { config: { deny: ["actions/checkout"] } } };

/** @hime5 fu4-rules.test.configs.short-cooldown */
const SHORT_COOLDOWN = { "dependabot-cooldown": { config: { days: 6 } } };

/** @hime5 fu4-rules.test.configs.every-audit */
const EVERY_AUDIT = pipe(
  Rec.keys(zizmorWith({}).plugin.rules),
  Arr.map((audit) => `zizmor/${audit}`),
);

const leftOutOf = (config: Fu4Config): readonly string[] =>
  Arr.sort(Arr.difference(EVERY_AUDIT, ruleNames(config)), Str.Order);

test.each([
  {
    preset: "zizmor()",
    config: zizmor(),
    leftOut: [...ONLINE, FORBIDDEN],
    asks: false,
  },
  {
    preset: "recommended()",
    config: recommended(),
    leftOut: [...ONLINE, FORBIDDEN],
    asks: false,
  },
  {
    preset: "zizmor({ online: true })",
    config: zizmor({ online: true }),
    leftOut: [FORBIDDEN],
    asks: true,
  },
  {
    preset: "recommended({ zizmor: { online: true } })",
    config: recommended({ zizmor: { online: true } }),
    leftOut: [FORBIDDEN],
    asks: true,
  },
  {
    preset: "recommended() with a list of forbidden actions",
    config: recommended({ zizmor: { rules: CHECKOUT_DENIED } }),
    leftOut: [...ONLINE],
    asks: false,
  },
])(
  "turns on the audits that $preset lets report, and asks GitHub only for the online ones",
  ({ config, leftOut, asks }) =>
    Effect.gen(function* turnedOn() {
      const queries = yield* queriesOf(config);

      expect(leftOutOf(config)).toStrictEqual(Arr.sort(leftOut, Str.Order));
      expect(Arr.isReadonlyArrayNonEmpty(queries)).toBe(asks);
    }).pipe(services.runPromise),
);

test(
  "reports what zizmor reports only to its strictest persona",
  inServices(
    Effect.gen(function* strictest() {
      const rules = yield* reported(
        { plugins: PLUGINS, rules: { "zizmor/self-hosted-runner": "error" } },
        { text: workflow("[self-hosted, linux]", "actions/checkout@v4") },
      );

      expect(rules).toStrictEqual(["zizmor/self-hosted-runner"]);
    }),
  ),
);

/** @hime5 fu4-rules.test.configs.needs-online */
const NEEDS_ONLINE = "settings: { zizmor: { online: true } }";

/** @hime5 fu4-rules.test.configs.needs-list */
const NEEDS_LIST =
  'settings: { zizmor: { rules: { "forbidden-uses": { config: { deny: ["<owner>/<repository>"] } } } } }';

/** @hime5 fu4-rules.test.configs.nothing-denied */
const NOTHING_DENIED = { zizmor: { rules: { "forbidden-uses": { config: { deny: [] } } } } };

test.each([
  ...pipe(
    ONLINE,
    Arr.map((rule) => ({ rule, settings: {}, needs: NEEDS_ONLINE })),
  ),
  { rule: FORBIDDEN, settings: {}, needs: NEEDS_LIST },
  { rule: FORBIDDEN, settings: NOTHING_DENIED, needs: NEEDS_LIST },
])("stops when $rule is turned on without $needs", ({ rule, settings, needs }) =>
  Effect.gen(function* withoutNeeds() {
    const failure = yield* reported({
      plugins: PLUGINS,
      rules: { [rule]: "error" },
      settings,
    }).pipe(Effect.flip);

    expect(failure.message).toContain(`\n  ${rule}: ${needs}`);
  }).pipe(services.runPromise),
);

test(
  "runs an audit that has the list it needs",
  inServices(
    Effect.gen(function* withList() {
      const rules = yield* reported(zizmor({ rules: CHECKOUT_DENIED }));

      expect(rules).toContain(FORBIDDEN);
    }),
  ),
);

test(
  "reports a line that has a comment for zizmor to ignore it",
  inServices(
    Effect.gen(function* commented() {
      const text = workflow("ubuntu-latest", "actions/checkout@v4 # zizmor: ignore[unpinned-uses]");
      const rules = yield* reported(zizmor(), { text });

      expect(rules).toContain("zizmor/unpinned-uses");
    }),
  ),
);

test(
  "leaves one file out of an audit through overrides",
  inServices(
    Effect.gen(function* overridden() {
      const release = ".github/workflows/release.yml";
      const found = yield* lintFiles(fu4(), {
        files: { [CI]: UNPINNED, [release]: UNPINNED },
        settings: {
          extends: [zizmor()],
          overrides: [{ files: [CI], rules: { "zizmor/unpinned-uses": "off" } }],
        },
      });

      expect(
        pipe(
          found,
          Arr.filter(({ rule }) => rule === "zizmor/unpinned-uses"),
          Arr.map(({ file }) => file),
        ),
      ).toStrictEqual([release]);
    }),
  ),
);

test(
  "passes actionlint options to the rules as settings",
  inServices(
    Effect.gen(function* actionlintSettings() {
      const text = workflow("ubuntu-latest", "actions/checkout@v4", NAMED_BY_VARIABLE);
      const plain = yield* reported(actionlint(), { text });
      const named = yield* reported(actionlint({ "config-variables": ["OTHER"] }), { text });

      expect(plain).not.toContain("actionlint/expression");
      expect(named).toContain("actionlint/expression");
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

test(
  "forwards actionlint and zizmor options through recommended()",
  inServices(
    Effect.gen(function* forwardsOptions() {
      const rules = yield* reported(
        recommended({
          actionlint: { "config-variables": ["OTHER"] },
          zizmor: { rules: CHECKOUT_DENIED },
        }),
        { text: workflow("ubuntu-latest", "actions/checkout@v4", NAMED_BY_VARIABLE) },
      );

      expect(rules).toContain("actionlint/expression");
      expect(rules).toContain(FORBIDDEN);
    }),
  ),
);

test.each([
  ...pipe(
    ["concerns", "persona", "minSeverity", "minConfidence", "githubHost", "persnoa"],
    Arr.map((option) => ({
      wrong: `${option}, an option that zizmor does not have`,
      settings: { zizmor: { [option]: "auditor" } },
      message: `invalid zizmor settings: Expected no excess property\n  at ["${option}"]`,
    })),
  ),
  ...pipe(
    ["ignore", "disable", "remap"],
    Arr.map((option) => ({
      wrong: `${option}, which an audit does not take`,
      settings: { zizmor: { rules: { "template-injection": { [option]: ["ci.yml:12"] } } } },
      message: `at ["rules"]["template-injection"]["${option}"]`,
    })),
  ),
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
    wrong: "a policy that would let some actions go unpinned",
    settings: {
      zizmor: { rules: { "unpinned-uses": { config: { policies: { "actions/*": "ref-pin" } } } } },
    },
    message: "invalid zizmor settings: unpinned-uses takes no config",
  },
  {
    wrong: "secrets that could be read outside of an environment",
    settings: { zizmor: { rules: { "secrets-outside-env": { config: { allow: ["TOKEN"] } } } } },
    message: "invalid zizmor settings: secrets-outside-env takes no config",
  },
  {
    wrong: "advisories to overlook",
    settings: {
      zizmor: { rules: { "known-vulnerable-actions": { config: { allow: ["GHSA-1"] } } } },
    },
    message: "invalid zizmor settings: known-vulnerable-actions takes no config",
  },
  {
    wrong: "runner groups to overlook",
    settings: {
      zizmor: { rules: { "self-hosted-runner": { config: { "allow-groups": ["large"] } } } },
    },
    message: 'self-hosted-runner: Expected no excess property\n  at ["allow-groups"]',
  },
  {
    wrong: "a cooldown shorter than the one the audit asks for by default",
    settings: { zizmor: { rules: { "dependabot-cooldown": { config: { days: 6 } } } } },
    message: 'dependabot-cooldown: Expected a value greater than or equal to 7\n  at ["days"]',
  },
  {
    wrong: "a config for an audit that zizmor does not have",
    settings: { zizmor: { rules: { "unpined-uses": { config: { policies: {} } } } } },
    message: "invalid zizmor settings: unknown audit: unpined-uses",
  },
  {
    wrong: "an option that actionlint does not have",
    settings: { actionlint: { labels: ["gpu"] } },
    message: 'invalid actionlint settings: Expected no excess property\n  at ["labels"]',
  },
  {
    wrong: "a value that an option of actionlint does not take",
    settings: { actionlint: { "config-variables": "DEPLOY" } },
    message: 'at ["config-variables"]',
  },
  {
    wrong: "labels of self-hosted runners, which would hide a misspelled label",
    settings: { actionlint: { "self-hosted-runner": { labels: ["gpu"] } } },
    message: 'Expected no excess property\n  at ["self-hosted-runner"]',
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
    const failure = yield* reported({
      plugins: PLUGINS,
      rules: {
        "actionlint/syntax-check": "error",
        "zizmor/unpinned-uses": "error",
        "practices/default-value": "error",
      },
      settings,
    }).pipe(Effect.flip);

    expect(failure.message).toContain("動けないルールがある");
    expect(failure.message).toContain(message);
  }).pipe(services.runPromise),
);

test.each([
  { preset: "zizmor()", config: zizmor({ rules: SHORT_COOLDOWN }) },
  { preset: "recommended()", config: recommended({ zizmor: { rules: SHORT_COOLDOWN } }) },
])("stops when $preset gets a wrong option, instead of turning the audits off", ({ config }) =>
  Effect.gen(function* stopped() {
    const failure = yield* reported(config).pipe(Effect.flip);

    expect(failure.message).toContain("invalid zizmor settings: dependabot-cooldown: ");
  }).pipe(services.runPromise),
);

test.each(["actionlint/syntax-check", "zizmor/unpinned-uses", "practices/default-value"])(
  "stops on options for %s, which takes none",
  (rule) =>
    Effect.gen(function* refused() {
      const failure = yield* linted({
        plugins: PLUGINS,
        rules: { [rule]: ["error", { policies: {} }] },
      }).pipe(Effect.flip);

      expect(failure.message).toContain(`["rules"]["${rule}"][1]["policies"]`);
    }).pipe(services.runPromise),
);
