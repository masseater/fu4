import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import type { Audit, AuditContext, Drafts } from "#/auditing/index.ts";
import { all, configurable, field, not, usageOf } from "#/coordinates/index.ts";
import type { Coordinate, FieldType } from "#/coordinates/index.ts";
import {
  SEVERITY,
  annotated,
  at,
  atPath,
  confidence,
  finding,
  hidden,
  primary,
  severity,
  withKeys,
  withinAt,
} from "#/findings/index.ts";
import { NODE_PACKAGE_MANAGER } from "#/package-managers/index.ts";
import {
  is,
  isNot,
  matchingCommands,
  reaches,
  reachesWithout,
  scriptDialectOf,
  startsWith,
  take,
} from "#/scripts/index.ts";
import type { Predicate, Taken } from "#/scripts/index.ts";
import { hasIdToken } from "#/views/index.ts";
import type { StepView } from "#/views/index.ts";

/** @hime5 fu4-zizmor-audits.rules.use-trusted-publishing-meta */
const meta = {
  ident: "use-trusted-publishing",
  desc: "prefer trusted publishing for authentication",
} as const;

/** @hime5 fu4-zizmor-audits.rules.manual-login-note */
const MANUAL_LOGIN_NOTE = "uses a manually-configured credential instead of Trusted Publishing";

/** @hime5 fu4-zizmor-audits.rules.python-indices */
const PYTHON_INDICES = ["https://upload.pypi.org/legacy/", "https://test.pypi.org/legacy/"];

/** @hime5 fu4-zizmor-audits.rules.ruby-indices */
const RUBY_INDICES = ["https://rubygems.org"];

/** @hime5 fu4-zizmor-audits.rules.npm-indices */
const NPM_INDICES = ["https://registry.npmjs.org", "https://registry.npmjs.org/"];

/** @hime5 fu4-zizmor-audits.rules.free-string */
const FREE = { type: "free-string" } as const;

/** @hime5 fu4-zizmor-audits.rules.boolean */
const BOOLEAN: Extract<FieldType, { readonly type: "boolean" }> = { type: "boolean" };

const exact = (items: readonly string[]) => ({ type: "exact", items }) as const;

const optIn = field("opt-in");

/** @hime5 fu4-zizmor-audits.rules.pypi-password */
const PYPI_PASSWORD = optIn("password")(FREE)(false);

/** @hime5 fu4-zizmor-audits.rules.pypi-index */
const PYPI_INDEX = all(
  optIn("repository-url")(exact(PYTHON_INDICES))(true),
  optIn("repository_url")(exact(PYTHON_INDICES))(true),
);

/** @hime5 fu4-zizmor-audits.rules.ruby-trusted */
const RUBY_TRUSTED = optIn("setup-trusted-publisher")(BOOLEAN)(true);

/** @hime5 fu4-zizmor-audits.rules.ruby-token */
const RUBY_TOKEN = optIn("api-token")(FREE)(false);

/** @hime5 fu4-zizmor-audits.rules.ruby-server */
const RUBY_SERVER = optIn("gem-server")(exact(RUBY_INDICES))(true);

/** @hime5 fu4-zizmor-audits.rules.npm-registry */
const NPM_REGISTRY = optIn("registry-url")(exact(NPM_INDICES))(true);

/** @hime5 fu4-zizmor-audits.rules.npm-auth */
const NPM_AUTH = optIn("always-auth")(BOOLEAN)(false);

/** @hime5 fu4-zizmor-audits.rules.actions */
const ACTIONS: readonly (readonly [Coordinate, readonly string[]])[] = [
  [
    configurable("pypa/gh-action-pypi-publish")(all(PYPI_PASSWORD, PYPI_INDEX)),
    ["with", "password"],
  ],
  [configurable("rubygems/release-gem")(not(RUBY_TRUSTED)), ["with", "setup-trusted-publisher"]],
  [
    configurable("rubygems/configure-rubygems-credentials")(all(RUBY_TOKEN, RUBY_SERVER)),
    ["with", "api-token"],
  ],
  [configurable("actions/setup-node")(all(NPM_REGISTRY, NPM_AUTH)), ["with", "always-auth"]],
];

/** @hime5 fu4-zizmor-audits.rules.publish-verb-by-name */
const VERB = {
  publish: "publish",
  push: "push",
  upload: "upload",
} as const;

/** @hime5 fu4-zizmor-audits.rules.program-by-name */
const PROGRAM = { nuget: "nuget", python: "python", twine: "twine" } as const;

/** @hime5 fu4-zizmor-audits.rules.publisher */
type Publisher = (args: readonly string[]) => boolean;

const DRY_RUN = isNot("--dry-run");

const NOT_DRY_RUN_OR_N = isNot("--dry-run", "-n");

const withoutDryRun = reachesWithout(DRY_RUN);

const withoutDryRunOrN = reachesWithout(NOT_DRY_RUN_OR_N);

const firstOf =
  (...values: readonly string[]) =>
  (args: readonly string[]): Option.Option<Taken> =>
    take(is(...values))(args);

const uv: Publisher = (args) =>
  Option.exists(firstOf(VERB.publish, "run")(args), ({ value, rest }) => {
    if (value === VERB.publish) {
      return pipe(rest, Arr.every(DRY_RUN));
    }
    return reaches(is(PROGRAM.twine), is(VERB.upload))(rest);
  });

const yarn: Publisher = (args) =>
  Option.exists(firstOf(VERB.publish, NODE_PACKAGE_MANAGER.npm)(args), ({ value, rest }) => {
    if (value === VERB.publish) {
      return true;
    }
    return withoutDryRunOrN(is(VERB.publish))(rest);
  });

const isNpm: Predicate = (arg) => arg === NODE_PACKAGE_MANAGER.npm || Str.startsWith("npm@")(arg);

const bunx: Publisher = (args) =>
  Option.exists(take(isNpm)(args), ({ rest }) => withoutDryRun(is(VERB.publish))(rest));

/** @hime5 fu4-zizmor-audits.rules.publisher-by-command */
const PUBLISHER_BY_COMMAND: Readonly<Record<string, Publisher>> = {
  cargo: withoutDryRunOrN(is(VERB.publish)),
  uv,
  uvx: reaches(startsWith(PROGRAM.twine), is(VERB.upload)),
  hatch: reaches(is(VERB.publish)),
  pdm: reaches(is(VERB.publish)),
  poetry: withoutDryRun(is(VERB.publish)),
  twine: reaches(is(VERB.upload)),
  pipx: reaches(is("run"), startsWith(PROGRAM.twine), is(VERB.upload)),
  gem: reaches(is(VERB.push)),
  bundle: reaches(is("exec"), is("gem"), is(VERB.push)),
  npm: withoutDryRun(is(VERB.publish)),
  yarn,
  pnpm: withoutDryRun(is(VERB.publish)),
  bunx,
  bun: withoutDryRun(is(VERB.publish)),
  nuget: reaches(is(VERB.push)),
  "nuget.exe": reaches(is(VERB.push)),
  dotnet: reaches(is(PROGRAM.nuget), is(VERB.push)),
};

/** @hime5 fu4-zizmor-audits.rules.publishers */
const PUBLISHERS: ReadonlyMap<string, Publisher> = new Map(Rec.toEntries(PUBLISHER_BY_COMMAND));

const pythonPublishes = reaches(is("-m"), is(PROGRAM.twine), is(VERB.upload));

export const isPublishCommand =
  (name: string) =>
  (args: readonly string[]): boolean =>
    Option.match(Option.fromNullishOr(PUBLISHERS.get(name)), {
      onSome: (publisher) => publisher(args),
      onNone: () => Str.startsWith(PROGRAM.python)(name) && pythonPublishes(args),
    });

export const publishCommands = matchingCommands((command) =>
  isPublishCommand(command.name)(command.args),
);

const actionFindings = (step: StepView): Drafts =>
  pipe(
    ACTIONS,
    Arr.flatMap(([coordinate, keys]) => {
      if (Option.isNone(usageOf(coordinate)(step))) {
        return [];
      }
      return [
        pipe(
          finding(meta),
          severity(SEVERITY.informational),
          confidence(SEVERITY.high),
          at(hidden(step.location)),
          atPath(step.location, primary, withKeys("uses"), annotated("this step")),
          atPath(step.location, primary, withKeys(...keys), annotated(MANUAL_LOGIN_NOTE)),
        ),
      ];
    }),
  );

const commandFindings = (step: StepView, run: string, context: AuditContext): Drafts =>
  pipe(
    Option.toArray(scriptDialectOf(step)),
    Arr.flatMap((dialect) => publishCommands(context.parseScript)(dialect, run)),
    Arr.map((command) =>
      pipe(
        finding(meta),
        severity(SEVERITY.informational),
        confidence(SEVERITY.high),
        at(hidden(step.location)),
        at(step.locationWithGrip),
        atPath(
          step.location,
          primary,
          withKeys("run"),
          withinAt(command.start)(command.text),
          annotated("this command"),
        ),
      ),
    ),
  );

/** @hime5 fu4-zizmor-audits.rules.use-trusted-publishing-audit */
export const useTrustedPublishing: Audit = {
  ...meta,
  step: (step, context) => {
    const { body } = step;
    if (body.type !== "run" || Option.exists(step.job, hasIdToken)) {
      return actionFindings(step);
    }
    return [...actionFindings(step), ...commandFindings(step, body.run, context)];
  },
  compositeStep: actionFindings,
};
