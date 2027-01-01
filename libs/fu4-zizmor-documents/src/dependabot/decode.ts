import { SCHEDULE_KEY } from "@r_masseater/fu4-rule-kit/keys";
import { Option, Result, pipe, Record as Rec } from "effect";

import {
  anyScalar,
  boolean,
  checked,
  defaulted,
  literal,
  missing,
  mistake,
  notUnsigned,
  optional,
  record,
  required,
  scalarOrVector,
  sequence,
  string,
  struct,
  unsigned,
} from "#/decoding/index.ts";
import type { Decoder, Fields, Mistake } from "#/decoding/index.ts";

import { ALLOW_DENY, DEPENDABOT_KEY, ECOSYSTEM } from "./model.ts";
import type { DependabotModel, UpdateModel } from "./model.ts";

/** @hime5 fu4-zizmor-documents.dependabot.schedule-interval-by-name */
const INTERVAL = {
  daily: "daily",
  weekly: "weekly",
  monthly: "monthly",
  quarterly: "quarterly",
  semiannually: "semiannually",
  yearly: "yearly",
  cron: "cron",
} as const;

/** @hime5 fu4-zizmor-documents.dependabot.schedule-days */
const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

/** @hime5 fu4-zizmor-documents.dependabot.dependency-types */
const DEPENDENCY_TYPES = ["direct", "indirect", "all", "production", "development"] as const;

/** @hime5 fu4-zizmor-documents.dependabot.digits */
const DIGITS = /^\d+$/u;

const lenientUnsigned: Decoder<number> = (node) =>
  Result.flatMap(anyScalar(node), (text) =>
    Result.liftPredicate(
      Number(text),
      () => DIGITS.test(text),
      () => notUnsigned(node),
    ),
  );

const strings = sequence(string);

const intervals = literal(Rec.values(INTERVAL));

const days = literal(DAYS);

const dependencyTypes = literal(DEPENDENCY_TYPES);

const updateTypes = sequence(literal(["major", "minor", "patch"]));

const insecureModes = literal(ALLOW_DENY);

const ecosystems = literal(Rec.values(ECOSYSTEM));

const rebaseStrategies = literal(["auto", "disabled"]);

const registries = scalarOrVector(string);

const versioningStrategies = literal([
  "auto",
  "increase",
  "increase-if-necessary",
  "lockfile-only",
  "widen",
]);

const schedule = struct((fields) =>
  Result.gen(function* decode() {
    const interval = yield* required("interval")(intervals)(fields);
    yield* optional("day")(days)(fields);
    yield* optional("time")(string)(fields);
    yield* optional(SCHEDULE_KEY.timezone)(string)(fields);
    const cronjob = yield* optional("cronjob")(string)(fields);
    if ((interval === INTERVAL.cron) !== Option.isSome(cronjob)) {
      return yield* Result.fail(
        mistake(fields.node)('"cronjob" is needed with the interval "cron", and only with it'),
      );
    }
    return interval;
  }),
);

const commitMessage = struct((fields) =>
  Result.all([
    optional("prefix")(string)(fields),
    optional("prefix-development")(string)(fields),
    optional("include")(string)(fields),
  ]),
);

const branchName = struct((fields) => optional("separator")(string)(fields));

const cooldown = struct((fields) =>
  Result.gen(function* decode() {
    const defaultDays = yield* optional("default-days")(unsigned)(fields);
    const semverMajorDays = yield* optional("semver-major-days")(unsigned)(fields);
    const semverMinorDays = yield* optional("semver-minor-days")(unsigned)(fields);
    const semverPatchDays = yield* optional("semver-patch-days")(unsigned)(fields);
    yield* checked("include")(strings)(fields);
    yield* checked("exclude")(strings)(fields);
    return { defaultDays, semverMajorDays, semverMinorDays, semverPatchDays };
  }),
);

const group = struct((fields) =>
  Result.all([
    optional("dependency-type")(dependencyTypes)(fields),
    checked("patterns")(strings)(fields),
    checked("exclude-patterns")(strings)(fields),
    checked("update-types")(updateTypes)(fields),
  ]),
);

const allowEntries = sequence(
  struct((each) =>
    Result.all([
      optional("dependency-name")(string)(each),
      optional("dependency-type")(dependencyTypes)(each),
    ]),
  ),
);

const groups = record(group);

const validateUpdate = (fields: Fields): Result.Result<unknown, Mistake> =>
  Result.all([
    checked(DEPENDABOT_KEY.allow)(allowEntries)(fields),
    checked("assignees")(strings)(fields),
    checked("groups")(groups)(fields),
    checked("open-pull-requests-limit")(unsigned)(fields),
    checked("rebase-strategy")(rebaseStrategies)(fields),
    checked("registries")(registries)(fields),
    checked("reviewers")(strings)(fields),
    optional(DEPENDABOT_KEY.schedule)(schedule)(fields),
    checked("vendor")(boolean)(fields),
    optional("versioning-strategy")(versioningStrategies)(fields),
    optional("exclude-paths")(strings)(fields),
  ]);

/** @hime5 fu4-zizmor-documents.dependabot.placement */
interface Placement {
  readonly directory: Option.Option<string>;
  readonly directories: Option.Option<readonly string[]>;
  readonly multiEcosystemGroup: Option.Option<string>;
  readonly patterns: Option.Option<readonly string[]>;
  readonly milestone: Option.Option<number>;
  readonly targetBranch: Option.Option<string>;
  readonly commitMessage: Option.Option<unknown>;
  readonly branchName: Option.Option<unknown>;
}

const placementOf = (fields: Fields): Result.Result<Placement, Mistake> =>
  Result.all({
    directory: optional("directory")(string)(fields),
    directories: optional("directories")(strings)(fields),
    multiEcosystemGroup: optional("multi-ecosystem-group")(string)(fields),
    patterns: optional("patterns")(strings)(fields),
    milestone: optional(DEPENDABOT_KEY.milestone)(unsigned)(fields),
    targetBranch: optional("target-branch")(string)(fields),
    commitMessage: optional("commit-message")(commitMessage)(fields),
    branchName: optional("pull-request-branch-name")(branchName)(fields),
  });

const conflictsWithGroup = (placement: Placement): boolean =>
  Option.isNone(placement.patterns) ||
  Option.isSome(placement.milestone) ||
  Option.isSome(placement.targetBranch) ||
  Option.isSome(placement.commitMessage) ||
  Option.isSome(placement.branchName);

/** @hime5 fu4-zizmor-documents.dependabot.group-conflict */
const GROUP_CONFLICT =
  '"multi-ecosystem-group" needs "patterns", and does not go with "milestone", "target-branch", "commit-message" or "pull-request-branch-name"';

const checkPlacement =
  ({ node }: Fields) =>
  (placement: Placement): Result.Result<Option.Option<string>, Mistake> => {
    if (Option.isNone(placement.directory) && Option.isNone(placement.directories)) {
      return Result.fail(missing(node, "directory", "directories"));
    }
    if (Option.isSome(placement.multiEcosystemGroup) && conflictsWithGroup(placement)) {
      return Result.fail(mistake(node)(GROUP_CONFLICT));
    }
    return Result.succeed(placement.multiEcosystemGroup);
  };

const update: Decoder<UpdateModel> = struct((fields) =>
  Result.gen(function* decode() {
    yield* validateUpdate(fields);
    const multiEcosystemGroup = yield* pipe(
      placementOf(fields),
      Result.flatMap(checkPlacement(fields)),
    );
    const packageEcosystem = yield* required("package-ecosystem")(ecosystems)(fields);
    const insecureExternalCodeExecution = yield* defaulted("insecure-external-code-execution")(
      insecureModes,
    )(() => "deny" as const)(fields);
    const cooldownOf = yield* optional("cooldown")(cooldown)(fields);
    return {
      packageEcosystem,
      insecureExternalCodeExecution,
      cooldown: cooldownOf,
      multiEcosystemGroup,
    };
  }),
);

const multiGroup = struct((fields) =>
  Result.all([
    required(DEPENDABOT_KEY.schedule)(schedule)(fields),
    checked("labels")(strings)(fields),
    optional(DEPENDABOT_KEY.milestone)(unsigned)(fields),
    checked("assignees")(strings)(fields),
    optional("target-branch")(string)(fields),
    optional("commit-message")(commitMessage)(fields),
    optional("pull-request-branch-name")(branchName)(fields),
  ]),
);

const multiGroups = record(multiGroup);

const updates = sequence(update);

export const decodeDependabot: Decoder<DependabotModel> = struct((fields) =>
  Result.gen(function* decode() {
    yield* required("version")(lenientUnsigned)(fields);
    yield* checked("enable-beta-ecosystems")(boolean)(fields);
    yield* checked("multi-ecosystem-groups")(multiGroups)(fields);
    const decoded = yield* required("updates")(updates)(fields);
    return { updates: decoded };
  }),
);
