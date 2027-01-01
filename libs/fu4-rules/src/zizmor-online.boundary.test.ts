import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { fu4 } from "@r_masseater/fu4";
import { testRepository } from "@r_masseater/vpa-lintframe/testing";
import {
  Array as Arr,
  ConfigProvider,
  Effect,
  Layer,
  ManagedRuntime,
  Option,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";
import type { Scope } from "effect";
import { FetchHttpClient } from "effect/http";
import { TestClock } from "effect/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { zizmor } from "./configs.ts";

type Repository = Effect.Success<ReturnType<typeof testRepository<ReturnType<typeof zizmor>>>>;

/** @hime5 fu4-rules.test.zizmor-online.diagnostic */
type Diagnostic = Effect.Success<ReturnType<Repository["lint"]>>[number];

/** @hime5 fu4-rules.test.zizmor-online.failure */
type Failure = Effect.Error<ReturnType<Repository["lint"]>>;

/** @hime5 fu4-rules.test.zizmor-online.tool-services */
type ToolServices = Effect.Services<ReturnType<Repository["lint"]>>;

type ZizmorOptions = NonNullable<Parameters<typeof zizmor>[0]>;

/** @hime5 fu4-rules.test.zizmor-online.tagged-commit */
const TAGGED = "1111111111111111111111111111111111111111";

/** @hime5 fu4-rules.test.zizmor-online.branch-head-commit */
const BRANCH_HEAD = "2222222222222222222222222222222222222222";

/** @hime5 fu4-rules.test.zizmor-online.orphan-commit */
const ORPHAN = "3333333333333333333333333333333333333333";

/** @hime5 fu4-rules.test.zizmor-online.other-tag-commit */
const OTHER_TAG = "4444444444444444444444444444444444444444";

/** @hime5 fu4-rules.test.zizmor-online.advisory */
const ADVISORY = "GHSA-aaaa-bbbb-cccc";

/** @hime5 fu4-rules.test.zizmor-online.not-found-status */
const NOT_FOUND = 404;

/** @hime5 fu4-rules.test.zizmor-online.unauthorized-status */
const UNAUTHORIZED = 401;

/** @hime5 fu4-rules.test.zizmor-online.forbidden-status */
const FORBIDDEN = 403;

/** @hime5 fu4-rules.test.zizmor-online.unavailable-status */
const UNAVAILABLE = 503;

/** @hime5 fu4-rules.test.zizmor-online.once */
const ONCE = 1;

/** @hime5 fu4-rules.test.zizmor-online.never */
const NEVER = 0;

/** @hime5 fu4-rules.test.zizmor-online.upload-pack-route */
const UPLOAD_PACK = "POST github.com/actions/checkout.git/git-upload-pack";

/** @hime5 fu4-rules.test.zizmor-online.compare-main-route */
const COMPARE_MAIN = `GET api.github.com/repos/actions/checkout/compare/refs/heads/main...${ORPHAN}`;

/** @hime5 fu4-rules.test.zizmor-online.flush-packet */
const FLUSH = "0000";

/** @hime5 fu4-rules.test.zizmor-online.packet-header-width */
const HEADER = 4;

/** @hime5 fu4-rules.test.zizmor-online.hex-radix */
const HEX = 16;

/** @hime5 fu4-rules.test.zizmor-online.respond */
type Respond = (request: Request) => Response | Promise<Response>;

/** @hime5 fu4-rules.test.zizmor-online.routes */
type Routes = Readonly<Record<string, Respond>>;

/** @hime5 fu4-rules.test.zizmor-online.ref-line */
type RefLine = readonly [string, string];

/** @hime5 fu4-rules.test.zizmor-online.server */
interface Server {
  readonly routes: Routes;
  readonly calls: () => readonly string[];
  readonly record: (key: string) => void;
}

/** @hime5 fu4-rules.test.zizmor-online.run */
interface Run {
  readonly uses: string;
  readonly server: Server;
  readonly env?: Readonly<Record<string, string>> | undefined;
  readonly zizmor?: ZizmorOptions;
}

const workflow = (uses: string): string =>
  `name: ci\non: push\npermissions: {}\njobs:\n  test:\n    name: test\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ${uses}\n`;

const json =
  (body: unknown): Respond =>
  () =>
    Response.json(body);

/** @hime5 fu4-rules.test.zizmor-online.branch-commits-route */
const BRANCH_COMMITS = `GET github.com/actions/checkout/branch_commits/${ORPHAN}`;

const listedUnder = (branches: readonly string[], tags: readonly string[]): Respond =>
  json({
    branches: pipe(
      branches,
      Arr.map((branch) => ({ branch })),
    ),
    tags,
  });

const pktLine = (data: string): string =>
  `${Str.padStart(HEADER, "0")((data.length + HEADER).toString(HEX))}${data}`;

const refLine = ([oid, name]: RefLine): string => pktLine(`${oid} ${name}\n`);

const packetsOf = (refs: readonly RefLine[]): string =>
  pipe(refs, Arr.map(refLine), Arr.append(FLUSH), Arr.join(""));

const refsBody =
  (refs: readonly RefLine[]): Respond =>
  () =>
    new Response(packetsOf(refs));

/** @hime5 fu4-rules.test.zizmor-online.base-refs */
const BASE_REFS: readonly RefLine[] = [
  [TAGGED, "refs/tags/v4.2.0"],
  [TAGGED, "refs/tags/v4"],
  [BRANCH_HEAD, "refs/heads/main"],
];

const checkoutRefs = (extra: readonly RefLine[]): Routes => ({
  [UPLOAD_PACK]: refsBody([...BASE_REFS, ...extra]),
});

/** @hime5 fu4-rules.test.zizmor-online.no-advisories */
const NO_ADVISORIES: Routes = { "POST api.osv.dev/v1/query": json({}) };

const serverOf = (routes: Routes): Server => {
  const calls: string[] = [];
  return {
    routes: { ...NO_ADVISORIES, ...routes },
    calls: () => calls,
    record: (key): void => {
      calls.push(key);
    },
  };
};

const missingRoute = (): Response => new Response("", { status: NOT_FOUND });

const fetchFor = (server: Server): typeof globalThis.fetch => {
  const fake: typeof globalThis.fetch = (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const key = `${request.method} ${url.host}${url.pathname}`;
    server.record(key);
    return Promise.resolve(
      Option.getOrElse(Rec.get(server.routes, key), () => missingRoute)(request),
    );
  };
  return fake;
};

const linted =
  ({ write, lint }: Repository) =>
  (run: Run): ReturnType<Repository["lint"]> => {
    const settings = zizmor({ online: true, ...run.zizmor });
    return write({ ".github/workflows/ci.yml": workflow(run.uses) }).pipe(
      Effect.andThen(lint(settings)),
      Effect.provideService(FetchHttpClient.Fetch, fetchFor(run.server)),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({ env: run.env ?? { GH_TOKEN: "test-token" } }),
      ),
    );
  };

const rules = (found: readonly Diagnostic[]): readonly string[] =>
  pipe(
    found,
    Arr.map((each) => each.rule),
  );

const messageOf =
  (rule: string) =>
  (found: readonly Diagnostic[]): string =>
    pipe(
      Arr.findFirst(found, (each) => each.rule === rule),
      Option.match({ onNone: () => "", onSome: (each) => each.message }),
    );

const messagesAbout =
  (ref: string) =>
  (found: readonly Diagnostic[]): readonly string[] =>
    pipe(
      found,
      Arr.map(({ message }) => message),
      Arr.filter(Str.includes(`cannot ask GitHub about actions/checkout@${ref}: `)),
    );

const count =
  (key: string) =>
  (server: Server): number =>
    Arr.filter(server.calls(), (call) => call === key).length;

/** @hime5 fu4-rules.test.zizmor-online.services */
const services = ManagedRuntime.make(nodeServices);

/** @hime5 fu4-rules.test.zizmor-online.outage-services */
const outageServices = nodeServices.pipe(Layer.merge(TestClock.layer()), ManagedRuntime.make);

afterAll(() => Promise.all([services.dispose(), outageServices.dispose()]));

/** @hime5 fu4-rules.test.zizmor-online.real-moment */
const realMoment = TestClock.withLive(Effect.sleep("20 millis"));

/** @hime5 fu4-rules.test.zizmor-online.seconds-passing */
const secondsPassing = realMoment.pipe(
  Effect.andThen(TestClock.adjust("1 second")),
  Effect.forever,
);

const throughWaits = (body: Effect.Effect<void, Failure, ToolServices>): Promise<void> =>
  outageServices.runPromise(Effect.raceFirst(body, secondsPassing));

const lintedFresh = (run: Run): ReturnType<Repository["lint"]> =>
  testRepository(fu4(), {}).pipe(
    Effect.flatMap((repository) => linted(repository)(run)),
    Effect.scoped,
  );

const inServices =
  (body: Effect.Effect<void, Failure, ToolServices | Scope.Scope>) => (): Promise<void> =>
    services.runPromise(Effect.scoped(body));

test(
  "flags a ref that names both a branch and a tag",
  inServices(
    Effect.gen(function* confused() {
      const server = serverOf(checkoutRefs([[BRANCH_HEAD, "refs/heads/v4"]]));
      const found = yield* lintedFresh({ uses: "actions/checkout@v4", server });

      expect(rules(found)).toContain("zizmor/ref-confusion");
    }),
  ),
);

test(
  "passes a ref that names only a tag",
  inServices(
    Effect.gen(function* tagOnly() {
      const server = serverOf(checkoutRefs([]));
      const found = yield* lintedFresh({ uses: "actions/checkout@v4", server });

      expect(rules(found)).not.toContain("zizmor/ref-confusion");
    }),
  ),
);

test(
  "flags a commit that no branch or tag contains",
  inServices(
    Effect.gen(function* impostor() {
      const server = serverOf({
        ...checkoutRefs([]),
        [BRANCH_COMMITS]: listedUnder([], []),
      });
      const found = yield* lintedFresh({ uses: `actions/checkout@${ORPHAN}`, server });

      expect(rules(found)).toContain("zizmor/impostor-commit");
    }),
  ),
);

test(
  "passes a commit that a tag points to",
  inServices(
    Effect.gen(function* tagged() {
      const server = serverOf(checkoutRefs([]));
      const uses = `actions/checkout@${TAGGED} # v4.2.0`;
      const found = yield* lintedFresh({ uses, server });

      expect(rules(found)).not.toContain("zizmor/impostor-commit");
      expect(rules(found)).not.toContain("zizmor/stale-action-refs");
      expect(rules(found)).not.toContain("zizmor/ref-version-mismatch");
    }),
  ),
);

test(
  "flags a pinned commit that no tag points to",
  inServices(
    Effect.gen(function* stale() {
      const server = serverOf(checkoutRefs([]));
      const uses = `actions/checkout@${BRANCH_HEAD}`;
      const found = yield* lintedFresh({ uses, server });

      expect(rules(found)).toContain("zizmor/stale-action-refs");
      expect(rules(found)).not.toContain("zizmor/impostor-commit");
    }),
  ),
);

test(
  "flags a version comment that points elsewhere",
  inServices(
    Effect.gen(function* mismatched() {
      const server = serverOf(checkoutRefs([[OTHER_TAG, "refs/tags/v5.0.0"]]));
      const found = yield* lintedFresh({ uses: `actions/checkout@${TAGGED} # v5.0.0`, server });

      expect(messageOf("zizmor/ref-version-mismatch")(found)).toContain(
        "tag points to commit 444444444444",
      );
    }),
  ),
);

/** @hime5 fu4-rules.test.zizmor-online.sha-256-commit */
const SHA_256 = "5555555555555555555555555555555555555555555555555555555555555555";

const sha256Refs =
  (refs: readonly RefLine[]): Respond =>
  (request) =>
    Effect.promise(() => request.text()).pipe(
      Effect.map((asked) => {
        if (Str.includes("object-format=sha256")(asked)) {
          return new Response(packetsOf(refs));
        }
        return new Response("");
      }),
      services.runPromise,
    );

test(
  "reads the tags of a repository whose objects are named by SHA-256",
  inServices(
    Effect.gen(function* sha256() {
      const server = serverOf({
        [UPLOAD_PACK]: sha256Refs([
          [SHA_256, "refs/tags/v4.2.0"],
          [SHA_256, "refs/heads/main"],
        ]),
      });
      const found = yield* lintedFresh({
        uses: `actions/checkout@${SHA_256} # v5.0.0`,
        server,
      });

      expect(rules(found)).toContain("zizmor/ref-version-mismatch");
      expect(rules(found)).not.toContain("zizmor/unpinned-uses");
      expect(rules(found)).not.toContain("zizmor/impostor-commit");
      expect(rules(found)).not.toContain("zizmor/stale-action-refs");
    }),
  ),
);

/** @hime5 fu4-rules.test.zizmor-online.event */
type Event = Readonly<Record<"introduced" | "fixed" | "last_affected", string>>;

/** @hime5 fu4-rules.test.zizmor-online.vulnerable */
interface Vulnerable {
  readonly events: readonly Partial<Event>[];
  readonly lastKnown?: string;
  readonly withdrawn?: string;
}

/** @hime5 fu4-rules.test.zizmor-online.fixed-later */
const FIXED_LATER: Vulnerable = { events: [{ introduced: "4.0.0" }, { fixed: "4.3" }] };

const advisoryRoutes = ({ events, lastKnown, ...rest }: Vulnerable = FIXED_LATER): Routes => ({
  ...checkoutRefs([]),
  "POST api.osv.dev/v1/query": json({
    vulns: [
      {
        id: ADVISORY,
        ...rest,
        affected: [
          {
            package: { name: "actions/checkout", ecosystem: "GitHub Actions" },
            ranges: [{ type: "ECOSYSTEM", events }],
            database_specific: { last_known_affected_version_range: lastKnown },
          },
        ],
        database_specific: { severity: "MODERATE" },
      },
    ],
  }),
});

test(
  "flags an action version with a known advisory",
  inServices(
    Effect.gen(function* vulnerable() {
      const server = serverOf(advisoryRoutes());
      const found = yield* lintedFresh({ uses: "actions/checkout@v4", server });
      const message = messageOf("zizmor/known-vulnerable-actions")(found);

      expect(message).toContain(ADVISORY);
      expect(message).toContain(`https://github.com/advisories/${ADVISORY}`);
    }),
  ),
);

test.each<{ readonly range: string; readonly vulnerable: Vulnerable }>([
  {
    range: "that ends before the version",
    vulnerable: { events: [{ introduced: "0" }, { fixed: "4.2.0" }] },
  },
  {
    range: "that starts after the version",
    vulnerable: { events: [{ introduced: "4.2.1" }] },
  },
  {
    range: "that an advisory closes only in its last known range",
    vulnerable: { events: [{ introduced: "2.26.11" }], lastKnown: "< 3.0.0" },
  },
  {
    range: "whose last affected version is older",
    vulnerable: { events: [{ introduced: "0" }, { last_affected: "4.1.9" }] },
  },
  {
    range: "of a withdrawn advisory",
    vulnerable: { ...FIXED_LATER, withdrawn: "2026-01-01T00:00:00Z" },
  },
])("does not flag a version for a range $range", ({ vulnerable }) =>
  inServices(
    Effect.gen(function* unaffected() {
      const server = serverOf(advisoryRoutes(vulnerable));
      const found = yield* lintedFresh({ uses: "actions/checkout@v4", server });

      expect(rules(found)).not.toContain("zizmor/known-vulnerable-actions");
    }),
  )(),
);

test.each<{ readonly range: string; readonly vulnerable: Vulnerable }>([
  {
    range: "that starts again after a fix",
    vulnerable: {
      events: [{ introduced: "0" }, { fixed: "3" }, { introduced: "4.1" }, { fixed: "4.2.1" }],
    },
  },
  {
    range: "whose last affected version is this one",
    vulnerable: { events: [{ introduced: "0" }, { last_affected: "4.2.0" }] },
  },
  { range: "that nothing closes", vulnerable: { events: [{ introduced: "4.2.0" }] } },
])("flags a version in a range $range", ({ vulnerable }) =>
  inServices(
    Effect.gen(function* affected() {
      const server = serverOf(advisoryRoutes(vulnerable));
      const found = yield* lintedFresh({ uses: "actions/checkout@v4", server });

      expect(messageOf("zizmor/known-vulnerable-actions")(found)).toContain(ADVISORY);
    }),
  )(),
);

const answering =
  (status: number): Respond =>
  () =>
    new Response("", { status });

const unreachable: Respond = () => {
  throw new TypeError("fetch failed");
};

test.each([
  { trouble: "there is no token", env: {}, answer: refsBody(BASE_REFS), reason: "no GitHub token" },
  {
    trouble: "the token is empty",
    env: { GH_TOKEN: "" },
    answer: refsBody(BASE_REFS),
    reason: "no GitHub token",
  },
  {
    trouble: "GitHub does not have the repository",
    answer: answering(NOT_FOUND),
    reason: "can't access actions/checkout: missing or you have no access",
  },
  {
    trouble: "GitHub refuses the repository with and without the token",
    answer: answering(UNAUTHORIZED),
    reason: "can't access actions/checkout: missing or you have no access",
  },
  {
    trouble: "GitHub is down",
    answer: answering(UNAVAILABLE),
    reason: "GitHub responded with 503",
  },
  { trouble: "GitHub cannot be reached", answer: unreachable, reason: "POST https://github.com" },
])("fails and names the action when $trouble", ({ env, answer, reason }) =>
  Effect.gen(function* failed() {
    const server = serverOf({ [UPLOAD_PACK]: answer });
    const found = yield* lintedFresh({ uses: "actions/checkout@v4", server, env });

    expect(Arr.join(messagesAbout("v4")(found), "\n")).toContain(reason);
  }).pipe(throughWaits),
);

const tagObject = (from: string, type: string, to: string): Routes => ({
  [`GET api.github.com/repos/actions/checkout/git/tags/${from}`]: json({
    object: { type, sha: to },
  }),
});

const compared = (commit: string, statuses: Readonly<Record<string, string>>): Routes => ({
  "GET api.github.com/repos/actions/checkout": json({ default_branch: "main" }),
  ...pipe(
    statuses,
    Rec.mapEntries((status, ref) => [
      `GET api.github.com/repos/actions/checkout/compare/refs/${ref}...${commit}`,
      json({ status }),
    ]),
  ),
});

test.each<{ readonly commit: string; readonly answers: Routes }>([
  {
    commit: "that GitHub lists under a branch",
    answers: { [BRANCH_COMMITS]: listedUnder(["main"], []) },
  },
  {
    commit: "that GitHub lists under a tag",
    answers: { [BRANCH_COMMITS]: listedUnder([], ["v3"]) },
  },
  {
    commit: "that is the object of an annotated tag",
    answers: tagObject(ORPHAN, "commit", TAGGED),
  },
  {
    commit: "that is the object of a tag of a tag",
    answers: {
      ...tagObject(ORPHAN, "tag", OTHER_TAG),
      ...tagObject(OTHER_TAG, "commit", TAGGED),
    },
  },
  {
    commit: "that is the head of the default branch",
    answers: compared(ORPHAN, { "heads/main": "identical" }),
  },
  {
    commit: "that only another branch contains",
    answers: compared(ORPHAN, { "heads/main": "diverged", "heads/release": "behind" }),
  },
  {
    commit: "that only a tag contains",
    answers: compared(ORPHAN, { "heads/main": "ahead", "tags/v4": "behind" }),
  },
])("passes a commit $commit", ({ answers }) =>
  inServices(
    Effect.gen(function* genuine() {
      const server = serverOf({
        ...checkoutRefs([[BRANCH_HEAD, "refs/heads/release"]]),
        ...answers,
      });
      const found = yield* lintedFresh({ uses: `actions/checkout@${ORPHAN}`, server });

      expect(rules(found)).toContain("zizmor/stale-action-refs");
      expect(rules(found)).not.toContain("zizmor/impostor-commit");
      expect(messagesAbout(ORPHAN)(found)).toStrictEqual([]);
    }),
  )(),
);

test(
  "flags a commit that every branch and tag lacks when GitHub does not list its branches",
  inServices(
    Effect.gen(function* unlisted() {
      const server = serverOf({
        ...checkoutRefs([[BRANCH_HEAD, "refs/heads/release"]]),
        ...tagObject(ORPHAN, "commit", OTHER_TAG),
        ...compared(OTHER_TAG, { "heads/main": "diverged", "heads/release": "ahead" }),
      });
      const found = yield* lintedFresh({ uses: `actions/checkout@${ORPHAN}`, server });

      expect(rules(found)).toContain("zizmor/impostor-commit");
      expect(Arr.filter(server.calls(), Str.includes("/branch_commits/"))).toStrictEqual([
        BRANCH_COMMITS,
      ]);
    }),
  ),
);

test.each([
  {
    trouble: "GitHub refuses to name the default branch",
    answers: { "GET api.github.com/repos/actions/checkout": answering(FORBIDDEN) },
    reason: "GitHub responded with 403 for the GitHub API",
  },
  {
    trouble: "GitHub answers with something else than the default branch",
    answers: { "GET api.github.com/repos/actions/checkout": json({}) },
    reason: "default_branch",
  },
])("fails and names the commit when $trouble", ({ answers, reason }) =>
  inServices(
    Effect.gen(function* undecided() {
      const server = serverOf({ ...checkoutRefs([]), ...answers });
      const found = yield* lintedFresh({ uses: `actions/checkout@${ORPHAN}`, server });

      expect(Arr.join(messagesAbout(ORPHAN)(found), "\n")).toContain(reason);
    }),
  )(),
);

test(
  "fails and names the action when the advisory database refuses",
  inServices(
    Effect.gen(function* refused() {
      const server = serverOf({
        ...checkoutRefs([]),
        "POST api.osv.dev/v1/query": answering(FORBIDDEN),
      });
      const found = yield* lintedFresh({ uses: "actions/checkout@v4", server });

      expect(Arr.join(messagesAbout("v4")(found), "\n")).toContain("OSV responded with 403");
    }),
  ),
);

const reachableByMain = (): Routes => ({
  ...checkoutRefs([]),
  "GET api.github.com/repos/actions/checkout": json({ default_branch: "main" }),
  [COMPARE_MAIN]: json({ status: "behind" }),
});

const compares = (server: Server): readonly string[] =>
  Arr.filter(server.calls(), Str.includes("/compare/"));

test(
  "compares against the default branch first and remembers reachable commits",
  inServices(
    Effect.gen(function* remembered() {
      const cold = serverOf(reachableByMain());
      const warm = serverOf(reachableByMain());
      const uses = `actions/checkout@${ORPHAN}`;
      const repository = yield* testRepository(fu4(), {});
      const first = yield* linted(repository)({ uses, server: cold });
      const second = yield* linted(repository)({
        uses,
        server: warm,
        env: { GH_TOKEN: "another-token" },
      });

      expect(rules(first)).not.toContain("zizmor/impostor-commit");
      expect(compares(cold)).toStrictEqual([COMPARE_MAIN]);
      expect(rules(second)).not.toContain("zizmor/impostor-commit");
      expect(count(COMPARE_MAIN)(warm)).toBe(NEVER);
    }),
  ),
);

test(
  "lists the refs of a repository once per run",
  inServices(
    Effect.gen(function* listedOnce() {
      const server = serverOf(checkoutRefs([]));
      yield* lintedFresh({ uses: "actions/checkout@v4", server });

      expect(count(UPLOAD_PACK)(server)).toBe(ONCE);
    }),
  ),
);

test(
  "confirms that a typosquatted repository exists",
  inServices(
    Effect.gen(function* typosquat() {
      const server = serverOf({
        "POST github.com/actoins/checkout.git/git-upload-pack": refsBody([
          [TAGGED, "refs/tags/v4"],
        ]),
      });
      const found = yield* lintedFresh({ uses: "actoins/checkout@v4", server });

      expect(messageOf("zizmor/typosquat-uses")(found)).toContain("resolves to a live repository");
    }),
  ),
);

test(
  "tells how to confirm a typosquatted repository when a token alone does not",
  inServices(
    Effect.gen(function* unconfirmed() {
      const server = serverOf({});
      const options = { online: false };
      const found = yield* lintedFresh({ uses: "actoins/checkout@v4", server, zizmor: options });

      expect(messageOf("zizmor/typosquat-uses")(found)).toContain(
        "run with `zizmor: { online: true }` to check whether this repository actually exists",
      );
      expect(server.calls()).toStrictEqual([]);
    }),
  ),
);

/** @hime5 fu4-rules.test.zizmor-online.lockfile */
const LOCKFILE = ".github/workflows/actions.lock";

test(
  "skips the ref and commit checks of a workflow that the lockfile covers",
  inServices(
    Effect.gen(function* locked() {
      const repository = yield* testRepository(fu4(), {
        [LOCKFILE]: "workflows:\n  '.github/workflows/ci.yml': []\n",
      });
      const server = serverOf({
        ...checkoutRefs([[BRANCH_HEAD, "refs/heads/v4"]]),
        [BRANCH_COMMITS]: listedUnder([], []),
      });
      const confused = yield* linted(repository)({ uses: "actions/checkout@v4", server });
      const impostor = yield* linted(repository)({ uses: `actions/checkout@${ORPHAN}`, server });

      expect(rules(confused)).not.toContain("zizmor/ref-confusion");
      expect(rules(impostor)).not.toContain("zizmor/impostor-commit");
    }),
  ),
);
