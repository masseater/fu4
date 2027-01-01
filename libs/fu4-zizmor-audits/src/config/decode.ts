import { strictly } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { ACCESS } from "@r_masseater/fu4-zizmor-documents/dependabot";
import type { AllowDeny } from "@r_masseater/fu4-zizmor-documents/dependabot";
import {
  Array as Arr,
  Option,
  Order,
  Record as Rec,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { parsePattern, patternKey } from "#/uses/index.ts";

import { USES_POLICIES, USES_POLICY } from "./model.ts";
import type { Config, PolicyEntry, UnpinnedUsesPolicies, UsesPolicy } from "./model.ts";

export type ParsedConfig<Value> = Result.Result<Value, string>;

/** @hime5 fu4-zizmor-audits.config.mapping */
type Mapping = Readonly<Record<string, unknown>>;

/** @hime5 fu4-zizmor-audits.config.default-cooldown */
const DEFAULT_COOLDOWN = 7;

/** @hime5 fu4-zizmor-audits.config.none */
const NONE = 0;

/** @hime5 fu4-zizmor-audits.config.strings */
const Strings = Schema.Array(Schema.String);

const Policies = Schema.Literals(USES_POLICIES);

/** @hime5 fu4-zizmor-audits.config.positive-int */
const PositiveInt = Schema.Int.check(Schema.isGreaterThan(NONE));

/** @hime5 fu4-zizmor-audits.config.raw-mapping */
const RawMapping = Schema.Record(Schema.String, Schema.Unknown);

/** @hime5 fu4-zizmor-audits.config.raw-rule */
const RawRule = Schema.Struct({ config: RawMapping });

/** @hime5 fu4-zizmor-audits.config.raw-rules */
export const RawRules = Schema.Record(Schema.String, RawRule);

/** @hime5 fu4-zizmor-audits.config.cooldown */
const Cooldown = Schema.Struct({
  days: Schema.optionalKey(PositiveInt),
});

/** @hime5 fu4-zizmor-audits.config.forbidden */
const Forbidden = Schema.Union([
  Schema.Struct({ allow: Strings }),
  Schema.Struct({ deny: Strings }),
]);

/** @hime5 fu4-zizmor-audits.config.allow */
const Allow = Schema.Struct({ allow: Schema.optionalKey(Strings) });

/** @hime5 fu4-zizmor-audits.config.unpinned */
const Unpinned = Schema.Struct({
  policies: Schema.optionalKey(Schema.Record(Schema.String, Policies)),
});

/** @hime5 fu4-zizmor-audits.config.runner */
const Runner = Schema.Struct({
  "deny-runners": Schema.optionalKey(Strings),
  "allow-groups": Schema.optionalKey(Strings),
});

/** @hime5 fu4-zizmor-audits.config.configured-by */
const CONFIGURED_BY = {
  cooldownDays: "dependabot-cooldown",
  forbiddenUses: "forbidden-uses",
  secretsAllow: "secrets-outside-env",
  unpinnedUses: "unpinned-uses",
  knownVulnerableAllow: "known-vulnerable-actions",
  runners: "self-hosted-runner",
} as const;

const refusalOf =
  (known: readonly string[]) =>
  (ident: string): Option.Option<string> => {
    if (!Arr.contains(known, ident)) {
      return Option.some(`unknown audit: ${ident}`);
    }
    if (!Arr.contains<string>(Rec.values(CONFIGURED_BY), ident)) {
      return Option.some(`${ident} takes no config`);
    }
    return Option.none();
  };

const settingOf =
  <Raw, Value>(decode: (input: unknown) => ParsedConfig<Raw>, fallback: () => Value) =>
  (finish: (decoded: Raw) => ParsedConfig<Value>) =>
  (config: Option.Option<Mapping>): ParsedConfig<Value> =>
    Option.match(config, {
      onNone: () => Result.succeed(fallback()),
      onSome: (each) => pipe(decode(each), Result.flatMap(finish)),
    });

const noStrings = (): readonly string[] => [];

const cooldownOf = settingOf(
  strictly(Cooldown),
  () => DEFAULT_COOLDOWN,
)((each) => Result.succeed(each.days ?? DEFAULT_COOLDOWN));

const patternsOf =
  (type: AllowDeny) =>
  (list: readonly string[]): ParsedConfig<Config["forbiddenUses"]> =>
    pipe(
      list,
      Arr.map(parsePattern),
      Result.all,
      Result.map((patterns) => Option.some({ type, patterns })),
    );

const forbiddenOf = settingOf(strictly(Forbidden), (): Config["forbiddenUses"] => Option.none())((
  each,
) => {
  if ("allow" in each) {
    return patternsOf(ACCESS.allow)(each.allow);
  }
  return patternsOf(ACCESS.deny)(each.deny);
});

const allowOf = settingOf(strictly(Allow), noStrings)((each) => Result.succeed(each.allow ?? []));

const secretsOf = (config: Option.Option<Mapping>): ParsedConfig<ReadonlySet<string>> =>
  pipe(
    allowOf(config),
    Result.map((list) => new Set([...pipe(list, Arr.map(Str.toLowerCase)), "github_token"])),
  );

const knownVulnerableOf = (config: Option.Option<Mapping>): ParsedConfig<ReadonlySet<string>> =>
  pipe(
    allowOf(config),
    Result.map((list) => new Set(list)),
  );

const runnersOf = settingOf(
  strictly(Runner),
  (): readonly [ReadonlySet<string>, ReadonlySet<string>] => [new Set(), new Set()],
)((each) => Result.succeed([new Set(each["deny-runners"]), new Set(each["allow-groups"])]));

const policyEntry = ([text, policy]: readonly [string, UsesPolicy]): ParsedConfig<PolicyEntry> =>
  pipe(
    parsePattern(text),
    Result.flatMap((pattern) => {
      if (pattern.type === "exact-with-ref") {
        return Result.fail(`cannot use exact ref patterns here: \`${text}\``);
      }
      return Result.succeed([pattern, policy] as const);
    }),
  );

const ownerOf = ([pattern]: PolicyEntry): string => {
  if ("owner" in pattern) {
    return pattern.owner;
  }
  return "";
};

const byPattern = Order.mapInput(
  Order.Tuple([Order.Number, Order.Array(Order.String)]),
  ([pattern]: PolicyEntry) => patternKey(pattern),
);

const fallbackOf = (entries: readonly PolicyEntry[]): UsesPolicy =>
  pipe(
    entries,
    Arr.findLast(([pattern]) => pattern.type === "any"),
    Option.map(([, policy]) => policy),
    Option.getOrElse((): UsesPolicy => USES_POLICY.hashPin),
  );

const treeOf = (entries: readonly PolicyEntry[]): UnpinnedUsesPolicies["tree"] =>
  pipe(
    entries,
    Arr.filter(([pattern]) => pattern.type !== "any"),
    Arr.groupBy(ownerOf),
    Rec.map(Arr.sortBy(byPattern)),
    Rec.toEntries,
    (each) => new Map(each),
  );

const unpinnedOf = settingOf(strictly(Unpinned), (): Readonly<Record<string, UsesPolicy>> => ({}))(
  (each) => Result.succeed(each.policies ?? {}),
);

const policiesOf = (config: Option.Option<Mapping>): ParsedConfig<UnpinnedUsesPolicies> =>
  pipe(
    unpinnedOf(config),
    Result.flatMap((policies) => Result.all(pipe(Rec.toEntries(policies), Arr.map(policyEntry)))),
    Result.map((entries) => ({ tree: treeOf(entries), fallback: fallbackOf(entries) })),
  );

const withRules = (rules: typeof RawRules.Type): ParsedConfig<Config> => {
  const of = (ident: string): Option.Option<Mapping> =>
    pipe(
      Rec.get(rules, ident),
      Option.map(({ config }) => config),
    );
  const settings = {
    cooldownDays: cooldownOf(of(CONFIGURED_BY.cooldownDays)),
    forbiddenUses: forbiddenOf(of(CONFIGURED_BY.forbiddenUses)),
    secretsAllow: secretsOf(of(CONFIGURED_BY.secretsAllow)),
    unpinnedUses: policiesOf(of(CONFIGURED_BY.unpinnedUses)),
    knownVulnerableAllow: knownVulnerableOf(of(CONFIGURED_BY.knownVulnerableAllow)),
    runners: runnersOf(of(CONFIGURED_BY.runners)),
  };
  return pipe(
    Result.all(settings),
    Result.map(({ runners: [denyRunners, allowGroups], ...rest }) => ({
      denyRunners,
      allowGroups,
      ...rest,
    })),
  );
};

export const loadConfig =
  (known: readonly string[]) =>
  (rules: typeof RawRules.Type): ParsedConfig<Config> =>
    pipe(
      Rec.keys(rules),
      Arr.map(refusalOf(known)),
      Arr.getSomes,
      Arr.head,
      Option.match({ onNone: () => withRules(rules), onSome: Result.fail }),
    );
