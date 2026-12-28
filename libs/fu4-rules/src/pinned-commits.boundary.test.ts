import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { NodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { lintFiles } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  Clock,
  ConfigProvider,
  Effect,
  FileSystem,
  Layer,
  ManagedRuntime,
  Option,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { TestClock } from "effect/testing";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { actionlint } from "./configs.ts";
import { DOCS } from "./messages.test.fixture.ts";

/** @hime5 fu4-rules.test.pinned-commits.services */
const services = ManagedRuntime.make(nodeServices);

/** @hime5 fu4-rules.test.pinned-commits.outage-services */
const outageServices = nodeServices.pipe(Layer.merge(TestClock.layer()), ManagedRuntime.make);

afterAll(() => Promise.all([services.dispose(), outageServices.dispose()]));

/** @hime5 fu4-rules.test.pinned-commits.real-moment */
const realMoment = TestClock.withLive(Effect.sleep("20 millis"));

/** @hime5 fu4-rules.test.pinned-commits.seconds-passing */
const secondsPassing = realMoment.pipe(
  Effect.andThen(TestClock.adjust("1 second")),
  Effect.forever,
);

const throughWaits = <Failure>(body: Effect.Effect<void, Failure, NodeServices>): Promise<void> =>
  outageServices.runPromise(Effect.raceFirst(body, secondsPassing));

/** @hime5 fu4-rules.test.pinned-commits.commit */
const COMMIT = "1111111111111111111111111111111111111111";

/** @hime5 fu4-rules.test.pinned-commits.raw */
const RAW = "https://raw.githubusercontent.com";

/** @hime5 fu4-rules.test.pinned-commits.checkout */
const CHECKOUT = `actions/checkout@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.upload */
const UPLOAD = `actions/upload-artifact@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.setup */
const SETUP = `masseater/ecosystems/.github/shared-actions/setup@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.paths-filter */
const PATHS_FILTER = `dorny/paths-filter@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.vault-action */
const VAULT = `hashicorp/vault-action@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.container-action */
const CONTAINER = `someone/container@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.request-action */
const REQUEST = `octokit/request-action@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.deploy */
const DEPLOY = `masseater/ecosystems/.github/workflows/deploy.yml@${COMMIT}`;

/** @hime5 fu4-rules.test.pinned-commits.not-found-status */
const NOT_FOUND = 404;

/** @hime5 fu4-rules.test.pinned-commits.too-many-status */
const TOO_MANY = 429;

/** @hime5 fu4-rules.test.pinned-commits.unavailable-status */
const UNAVAILABLE = 503;

/** @hime5 fu4-rules.test.pinned-commits.outage-millis */
const OUTAGE = 8000;

/** @hime5 fu4-rules.test.pinned-commits.respond */
type Respond = () => Response;

/** @hime5 fu4-rules.test.pinned-commits.answers */
type Answers = Readonly<Record<string, Respond>>;

/** @hime5 fu4-rules.test.pinned-commits.git-hub */
interface GitHub {
  readonly fetch: typeof globalThis.fetch;
  readonly asked: () => readonly string[];
}

const saying =
  (text: string): Respond =>
  () =>
    new Response(text);

const refusing =
  (status: number, headers: Readonly<Record<string, string>> = {}): Respond =>
  () =>
    new Response("", { status, headers });

const unreachable: Respond = () => {
  throw new TypeError("fetch failed");
};

const publicFile = (path: string): string => {
  const [owner, repo = "", ...inside] = Str.split("/")(path);
  return `${RAW}/${owner}/${repo}/${COMMIT}/${Arr.join(inside, "/")}`;
};

const privateFile = (path: string): string => {
  const [owner, repo = "", ...inside] = Str.split("/")(path);
  return `https://api.github.com/repos/${owner}/${repo}/contents/${Arr.join(inside, "/")}?ref=${COMMIT} Bearer secret`;
};

/** @hime5 fu4-rules.test.pinned-commits.files */
const FILES: Answers = pipe(
  {
    "actions/checkout/action.yml": `name: Checkout\ninputs:\n  repository:\n    default: \${{ github.repository }}\n    required: true\n  fetch-depth:\n    default: 1\n  old:\n    deprecationMessage: Use new\nruns:\n  using: node24\n  main: index.js\n`,
    "actions/upload-artifact/action.yml":
      "name: Upload\ninputs:\n  name:\n    default: artifact\n  path:\n    required: true\noutputs:\n  artifact-id: {}\nruns:\n  using: node24\n  main: index.js\n",
    "dorny/paths-filter/action.yml":
      "name: Filter\ninputs:\n  filters:\n    required: true\noutputs:\n  changes: {}\nruns:\n  using: node24\n  main: index.js\n",
    "hashicorp/vault-action/action.yml":
      "name: Vault\ninputs:\n  secrets: {}\nruns:\n  using: node24\n  main: index.js\n",
    "someone/container/action.yml":
      "name: Container\ninputs:\n  file: {}\nruns:\n  using: Docker\n  image: Dockerfile\n",
    "octokit/request-action/action.yaml":
      "name: Request\ninputs:\n  route: {}\nruns:\n  using: node24\n  main: index.js\n",
    "masseater/ecosystems/.github/shared-actions/setup/action.yml": `name: Setup\ninputs:\n  cache:\n    required: true\noutputs:\n  root:\n    value: \${{ steps.where.outputs.root }}\nruns:\n  using: composite\n  steps:\n    - id: where\n      run: echo\n      shell: bash\n`,
    "masseater/ecosystems/.github/workflows/deploy.yml":
      "on:\n  workflow_call:\n    inputs:\n      target:\n        type: string\n        required: true\n      wait:\n        type: boolean\n    secrets:\n      TOKEN:\n        required: true\n    outputs:\n      url:\n        value: a\njobs: {}\n",
  },
  Rec.mapEntries((text, path) => [publicFile(path), saying(text)]),
);

const gitHubWith = (answers: Answers): GitHub => {
  const asked: string[] = [];
  return {
    asked: () => Arr.sort(asked, Str.Order),
    fetch: (input, init): Promise<Response> => {
      const request = new Request(input, init);
      const token = Option.fromNullishOr(request.headers.get("Authorization"));
      const key = Arr.join([request.url, ...Option.toArray(token)], " ");
      asked.push(key);
      return Promise.resolve(Option.getOrElse(Rec.get(answers, key), () => refusing(NOT_FOUND))());
    },
  };
};

/** @hime5 fu4-rules.test.pinned-commits.run */
interface Run {
  readonly text: string;
  readonly github: GitHub;
  readonly path?: string;
  readonly cache?: string;
  readonly env?: Readonly<Record<string, string>>;
}

/** @hime5 fu4-rules.test.pinned-commits.fresh-cache */
const freshCache = FileSystem.FileSystem.pipe(
  Effect.flatMap((fileSystem) => fileSystem.makeTempDirectory({ prefix: "fu4-pinned-" })),
);

const linted = Effect.fn(function* linted({ text, github, path, cache, env }: Run) {
  const directory = yield* Option.match(Option.fromNullishOr(cache), {
    onNone: () => freshCache,
    onSome: Effect.succeed,
  });
  const provider = ConfigProvider.fromEnv({ env: { XDG_CACHE_HOME: directory, ...env } });
  return yield* lintFiles(fu4(), {
    files: { [path ?? ".github/workflows/ci.yml"]: text },
    settings: actionlint(),
  }).pipe(
    Effect.provideService(FetchHttpClient.Fetch, github.fetch),
    Effect.provideService(ConfigProvider.ConfigProvider, provider),
  );
});

const said = (findings: Effect.Success<ReturnType<typeof linted>>): readonly string[] =>
  pipe(
    findings,
    Arr.map(
      ({ line, column, rule, message }) =>
        `${line}:${column} ${rule} ${Str.replace(DOCS, "")(message)}`,
    ),
  );

const indented = (indent: string, text: string): string =>
  pipe(
    Str.split("\n")(text),
    Arr.map((line) => `${indent}${line}`),
    Arr.join("\n"),
  );

const inWorkflow = (steps: string): string =>
  `on: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n${indented("      ", steps)}\n`;

const inAction = (steps: string): string =>
  `name: Test\ndescription: Tests\nruns:\n  using: composite\n  steps:\n${indented("      ", steps)}\n`;

const calling = (job: string): string =>
  `on: push\njobs:\n  deploy:\n    uses: ${DEPLOY}\n${indented("    ", job)}\n`;

const readsOutput = (uses: string, output: string): string =>
  `- id: found\n  uses: ${uses}\n  with:\n    cache: all\n- run: echo\n  shell: bash\n  env:\n    ROOT: \${{ steps.found.outputs.${output} }}`;

/** @hime5 fu4-rules.test.pinned-commits.wrong-steps */
const WRONG_STEPS = [
  {
    mistake: "an input that the action does not have",
    steps: `- uses: ${CHECKOUT}\n  with:\n    fetch-dept: 1`,
    messages: [
      `8:11 actionlint/action input "fetch-dept" is not defined in action "${CHECKOUT}". available inputs are "fetch-depth", "old", "repository"`,
    ],
  },
  {
    mistake: "a required input that is left out",
    steps: `- uses: ${UPLOAD}`,
    messages: [
      `6:15 actionlint/action missing input "path" which is required by action "${UPLOAD}". all required inputs are "path"`,
    ],
  },
  {
    mistake: "an output that the shared action does not have",
    steps: readsOutput(SETUP, "rot"),
    messages: [
      '13:21 actionlint/expression property "rot" is not defined in object type {root: string}',
    ],
  },
];

describe("compares a call with the action.yml of the commit it is pinned to", () => {
  test.each(WRONG_STEPS)("$mistake", ({ steps, messages }) =>
    Effect.gen(function* wrong() {
      const github = gitHubWith(FILES);
      const workflow = yield* linted({ text: inWorkflow(steps), github });
      const action = yield* linted({ text: inAction(steps), github, path: "action.yml" });

      expect(said(workflow)).toStrictEqual(messages);
      expect(said(action)).toStrictEqual(messages);
    }).pipe(services.runPromise),
  );

  test.each([
    { call: "that is right", steps: `- uses: ${CHECKOUT}\n  with:\n    fetch-depth: 0` },
    { call: "that writes a name in capitals", steps: `- uses: ${UPLOAD}\n  with:\n    PATH: a` },
    { call: "that reads an output", steps: readsOutput(SETUP, "root") },
    { call: "that gives a deprecated input", steps: `- uses: ${CHECKOUT}\n  with:\n    old: 1` },
    {
      call: "whose outputs are named by its inputs",
      steps: `- id: found\n  uses: ${PATHS_FILTER}\n  with:\n    filters: a\n- run: echo\n  shell: bash\n  env:\n    SRC: \${{ steps.found.outputs.src }}`,
    },
    {
      call: "whose outputs are named by the secrets it asks for",
      steps: `- id: found\n  uses: ${VAULT}\n  with:\n    secrets: ci data | TOKEN\n- run: echo\n  shell: bash\n  env:\n    TOKEN: \${{ steps.found.outputs.TOKEN }}`,
    },
    {
      call: "that gives a container its arguments",
      steps: `- uses: ${CONTAINER}\n  with:\n    file: a\n    args: --quiet\n    entrypoint: /bin/sh`,
    },
    {
      call: "whose inputs are named by the route",
      steps: `- uses: ${REQUEST}\n  with:\n    route: GET /user\n    page: 1`,
    },
  ])("passes a call $call", ({ steps }) =>
    Effect.gen(function* right() {
      const findings = yield* linted({ text: inWorkflow(steps), github: gitHubWith(FILES) });

      expect(said(findings)).toStrictEqual([]);
    }).pipe(services.runPromise),
  );
});

describe("compares a call with the reusable workflow of the commit it is pinned to", () => {
  test.each([
    {
      call: "that is right",
      job: "with:\n  target: a\n  wait: true\nsecrets:\n  TOKEN: a",
      messages: [],
    },
    {
      call: "that gives a text where a boolean is declared",
      job: "with:\n  target: a\n  wait: a\nsecrets: inherit",
      messages: [],
    },
    { call: "that passes every secret", job: "with:\n  target: a\nsecrets: inherit", messages: [] },
    {
      call: "that leaves an input and a secret out",
      job: "with:\n  wait: true",
      messages: [
        `4:11 actionlint/workflow-call input "target" is required by "${DEPLOY}" reusable workflow`,
        `4:11 actionlint/workflow-call secret "TOKEN" is required by "${DEPLOY}" reusable workflow`,
      ],
    },
    {
      call: "with names that the workflow does not have",
      job: "with:\n  target: a\n  tagret: a\nsecrets:\n  TOKEN: a\n  TOKNE: a",
      messages: [
        `7:7 actionlint/workflow-call input "tagret" is not defined in "${DEPLOY}" reusable workflow. defined inputs are "target", "wait"`,
        `10:7 actionlint/workflow-call secret "TOKNE" is not defined in "${DEPLOY}" reusable workflow. defined secret is "TOKEN"`,
      ],
    },
  ])("$call", ({ job, messages }) =>
    Effect.gen(function* called() {
      const findings = yield* linted({ text: calling(job), github: gitHubWith(FILES) });

      expect(said(findings)).toStrictEqual(messages);
    }).pipe(services.runPromise),
  );

  test("an output that the workflow does not have", () =>
    Effect.gen(function* output() {
      const text = `${calling("with:\n  target: a\nsecrets: inherit")}  after:\n    needs: deploy\n    runs-on: ubuntu-latest\n    env:\n      URL: \${{ needs.deploy.outputs.ulr }}\n    steps:\n      - run: echo\n`;
      const findings = yield* linted({ text, github: gitHubWith(FILES) });

      expect(said(findings)).toStrictEqual([
        '12:16 actionlint/expression property "ulr" is not defined in object type {url: string}',
      ]);
    }).pipe(services.runPromise));
});

/** @hime5 fu4-rules.test.pinned-commits.misspelled */
const MISSPELLED = inWorkflow(`- uses: ${CHECKOUT}\n  with:\n    fetch-dept: 1`);

const notDefined = (inputs: string): string =>
  `8:11 actionlint/action input "fetch-dept" is not defined in action "${CHECKOUT}". available inputs are ${inputs}`;

/** @hime5 fu4-rules.test.pinned-commits.workflows-at-once */
const WORKFLOWS = ["a.yml", "b.yml", "c.yml", "d.yml", "e.yml"];

test("asks for a commit once for all files of a run", () =>
  Effect.gen(function* once() {
    const cache = yield* freshCache;
    const github = gitHubWith(FILES);
    const findings = yield* Effect.forEach(
      WORKFLOWS,
      (name) => linted({ text: MISSPELLED, github, cache, path: `.github/workflows/${name}` }),
      { concurrency: "unbounded" },
    );

    expect(pipe(findings, Arr.map(said))).toStrictEqual(
      pipe(
        WORKFLOWS,
        Arr.map(() => [notDefined('"fetch-depth", "old", "repository"')]),
      ),
    );
    expect(github.asked()).toStrictEqual([publicFile("actions/checkout/action.yml")]);
  }).pipe(services.runPromise));

test("asks for a commit never again on the same machine", () =>
  Effect.gen(function* kept() {
    const fileSystem = yield* FileSystem.FileSystem;
    const cache = yield* freshCache;
    const offline = gitHubWith({ [publicFile("actions/checkout/action.yml")]: unreachable });
    const first = yield* linted({ text: MISSPELLED, github: gitHubWith(FILES), cache });
    const second = yield* linted({ text: MISSPELLED, github: offline, cache });
    const written = yield* fileSystem.readDirectory(cache);

    expect(said(second)).toStrictEqual(said(first));
    expect(offline.asked()).toStrictEqual([]);
    expect(written).toStrictEqual(["fu4"]);
  }).pipe(services.runPromise));

/** @hime5 fu4-rules.test.pinned-commits.only-ref */
const ONLY_REF = "inputs:\n  ref: {}\n";

test("reads action.yaml where there is no action.yml", () =>
  Effect.gen(function* yaml() {
    const github = gitHubWith({
      [publicFile("actions/checkout/action.yaml")]: saying(ONLY_REF),
    });
    const findings = yield* linted({ text: MISSPELLED, github });

    expect(said(findings)).toStrictEqual([notDefined('"ref"')]);
    expect(github.asked()).toStrictEqual([
      publicFile("actions/checkout/action.yaml"),
      publicFile("actions/checkout/action.yml"),
    ]);
  }).pipe(services.runPromise));

test.each([
  { trouble: "the repository is private", answers: {} },
  {
    trouble: "GitHub answers too many requests",
    answers: {
      [publicFile("actions/checkout/action.yml")]: refusing(TOO_MANY, { "Retry-After": "3600" }),
    },
  },
])("shows GitHub the token, and nobody else, only when $trouble", ({ answers }) =>
  Effect.gen(function* withToken() {
    const github = gitHubWith({
      ...answers,
      [privateFile("actions/checkout/action.yml")]: saying(ONLY_REF),
    });
    const env = { GH_TOKEN: "secret" };
    const findings = yield* linted({ text: MISSPELLED, github, env });
    const shown = pipe(github.asked(), Arr.filter(Str.includes("secret")));

    expect(said(findings)).toStrictEqual([notDefined('"ref"')]);
    expect(shown).toStrictEqual([privateFile("actions/checkout/action.yml")]);
  }).pipe(services.runPromise),
);

test.each([
  { trouble: "GitHub cannot be reached", answer: unreachable, reason: RAW },
  { trouble: "there is no such commit", answer: refusing(NOT_FOUND), reason: "404" },
  {
    trouble: "neither the public address nor the token gives the file",
    answer: refusing(NOT_FOUND),
    env: { GH_TOKEN: "secret" },
    reason: "404 for https://api.github.com",
  },
  {
    trouble: "the file there is not YAML",
    answer: saying("inputs: ["),
    reason: "could not parse as YAML",
  },
])("fails and names the action and its commit when $trouble", ({ answer, env, reason }) =>
  Effect.gen(function* failed() {
    const github = gitHubWith({ [publicFile("actions/checkout/action.yml")]: answer });
    const findings = yield* linted({ text: MISSPELLED, github, env: env ?? {} });
    const [message] = said(findings);

    expect(message).toContain(`cannot read what ${CHECKOUT} declares: `);
    expect(message).toContain(reason);
  }).pipe(throughWaits),
);

test.each([
  { trouble: "says nothing about when it is back", headers: {}, asks: 5 },
  { trouble: "says when it is back", headers: { "Retry-After": "8" }, asks: 2 },
])("waits for a GitHub that is down for seconds and $trouble", ({ headers, asks }) =>
  Effect.gen(function* recovered() {
    const clock = yield* Clock.Clock;
    const back = clock.currentTimeMillisUnsafe() + OUTAGE;
    const action = publicFile("actions/checkout/action.yml");
    const answer: Respond = () => {
      if (clock.currentTimeMillisUnsafe() < back) {
        return refusing(UNAVAILABLE, headers)();
      }
      return saying(ONLY_REF)();
    };
    const github = gitHubWith({ [action]: answer });
    const findings = yield* linted({ text: MISSPELLED, github });

    expect(said(findings)).toStrictEqual([notDefined('"ref"')]);
    expect(github.asked().length).toBeLessThanOrEqual(asks);
  }).pipe(throughWaits),
);

test("asks nothing about what is not pinned to a commit of a repository", () =>
  Effect.gen(function* quiet() {
    const github = gitHubWith({});
    const text = `${inWorkflow(
      Arr.join(
        [
          "- uses: actions/checkout@v6",
          "- uses: actions/checkout@1111111",
          "- uses: someone/unknown@main",
          `- uses: docker://ghcr.io/someone/image@sha256:${COMMIT}`,
          "- uses: ./missing",
          "- uses: $/missing",
        ],
        "\n",
      ),
    )}  call:\n    uses: masseater/ecosystems/.github/workflows/deploy.yml@main\n`;
    const findings = yield* linted({ text, github });

    expect(said(findings)).toStrictEqual([]);
    expect(github.asked()).toStrictEqual([]);
  }).pipe(services.runPromise));
