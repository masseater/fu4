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

import type {
  Config,
  IgnoreRule,
  PolicyEntry,
  RuleConfig,
  UnpinnedUsesPolicies,
  UsesPolicy,
  AllowDeny,
} from "#/audit-workflows/config-model.ts";
import { ACCESS, USES_POLICIES, USES_POLICY } from "#/audit-workflows/config-model.ts";
import { SEVERITIES } from "#/audit-workflows/finding-model.ts";
import { strictly } from "#/plugin-settings.ts";

import { parsePattern, patternKey } from "./uses.ts";

export type ParsedConfig<Value> = Result.Result<Value, string>;

/** @hime5 fu4-rules.config-decode.mapping */
type Mapping = Readonly<Record<string, unknown>>;

/** @hime5 fu4-rules.config-decode.default-cooldown */
const DEFAULT_COOLDOWN = 7;

/** @hime5 fu4-rules.config-decode.none */
const NONE = 0;

/** @hime5 fu4-rules.config-decode.one-based */
const ONE_BASED = 1;

/** @hime5 fu4-rules.config-decode.position-parts */
const POSITION_PARTS = 2;

/** @hime5 fu4-rules.config-decode.yaml-extensions */
const YAML_EXTENSIONS: readonly string[] = [".yml", ".yaml"];

const isYamlFile = (filename: string): boolean =>
  pipe(
    YAML_EXTENSIONS,
    Arr.some((ext) => Str.endsWith(ext)(filename)),
  );

/** @hime5 fu4-rules.config-decode.positive */
const POSITIVE = /^[1-9]\d*$/u;

/** @hime5 fu4-rules.config-decode.strings */
const Strings = Schema.Array(Schema.String);

const Severities = Schema.Literals(SEVERITIES);

const Policies = Schema.Literals(USES_POLICIES);

/** @hime5 fu4-rules.config-decode.positive-int */
const PositiveInt = Schema.Int.check(Schema.isGreaterThan(NONE));

/** @hime5 fu4-rules.config-decode.raw-mapping */
const RawMapping = Schema.Record(Schema.String, Schema.Unknown);

/** @hime5 fu4-rules.config-decode.remap */
const Remap = Schema.Struct({
  severity: Severities.pipe(Schema.NullOr, Schema.optionalKey),
});

/** @hime5 fu4-rules.config-decode.raw-rule */
const RawRule = Schema.Struct({
  disable: Schema.optionalKey(Schema.Boolean),
  ignore: Schema.optionalKey(Strings),
  config: RawMapping.pipe(Schema.NullOr, Schema.optionalKey),
  remap: Remap.pipe(Schema.NullOr, Schema.optionalKey),
});

/** @hime5 fu4-rules.config-decode.raw-rules */
const RawRules = Schema.NullishOr(Schema.Record(Schema.String, RawRule));

/** @hime5 fu4-rules.config-decode.cooldown */
const Cooldown = Schema.Struct({
  days: Schema.optionalKey(PositiveInt),
});

/** @hime5 fu4-rules.config-decode.forbidden */
const Forbidden = Schema.Union([
  Schema.Struct({ allow: Strings }),
  Schema.Struct({ deny: Strings }),
]);

/** @hime5 fu4-rules.config-decode.allow */
const Allow = Schema.Struct({ allow: Schema.optionalKey(Strings) });

/** @hime5 fu4-rules.config-decode.unpinned */
const Unpinned = Schema.Struct({
  policies: Schema.optionalKey(Schema.Record(Schema.String, Policies)),
});

/** @hime5 fu4-rules.config-decode.runner */
const Runner = Schema.Struct({
  "deny-runners": Schema.optionalKey(Strings),
  "allow-groups": Schema.optionalKey(Strings),
});

/** @hime5 fu4-rules.config-decode.configured-by */
const CONFIGURED_BY = {
  cooldownDays: "dependabot-cooldown",
  forbiddenUses: "forbidden-uses",
  secretsAllow: "secrets-outside-env",
  unpinnedUses: "unpinned-uses",
  knownVulnerableAllow: "known-vulnerable-actions",
  runners: "self-hosted-runner",
} as const;

const positiveOf = (text: Option.Option<string>): ParsedConfig<Option.Option<number>> =>
  Option.match(text, {
    onNone: () => Result.succeed(Option.none()),
    onSome: (each) =>
      Result.liftPredicate(
        Option.some(Number(each)),
        () => POSITIVE.test(each),
        () => "invalid number (must be 1-based)",
      ),
  });

const ignoreRule = (value: string): ParsedConfig<IgnoreRule> => {
  const parts = Str.split(":")(value);
  const positions = Arr.takeRight(Arr.drop(parts, ONE_BASED), POSITION_PARTS);
  const filename = Arr.join(Arr.dropRight(parts, positions.length), ":");
  const [line, column] = positions;
  if (!isYamlFile(filename)) {
    return Result.fail(`invalid workflow filename: ${filename}`);
  }
  return Result.gen(function* decode() {
    const lineOf = yield* positiveOf(Option.fromNullishOr(line));
    const columnOf = yield* positiveOf(Option.fromNullishOr(column));
    return { filename, line: lineOf, column: columnOf };
  });
};

const ruleOf = (raw: typeof RawRule.Type): ParsedConfig<RuleConfig> =>
  pipe(
    raw.ignore ?? [],
    Arr.map(ignoreRule),
    Result.all,
    Result.map((ignore) => ({
      disable: raw.disable === true,
      ignore,
      config: Option.fromNullishOr(raw.config),
      remap: pipe(
        Option.fromNullishOr(raw.remap),
        Option.flatMap((remap) => Option.fromNullishOr(remap.severity)),
      ),
    })),
  );

const takesConfig =
  (ident: string) =>
  ({ config }: RuleConfig): boolean =>
    Option.isNone(config) || Arr.contains<string>(Rec.values(CONFIGURED_BY), ident);

const ruleEntry = ([ident, raw]: readonly [string, typeof RawRule.Type]): ParsedConfig<
  readonly [string, RuleConfig]
> =>
  pipe(
    ruleOf(raw),
    Result.filterOrFail(takesConfig(ident), () => `${ident} takes no config`),
    Result.map((rule) => [ident, rule] as const),
  );

const decodeRules = strictly(RawRules);

const knownRule =
  (known: readonly string[]) =>
  (ident: string): ParsedConfig<string> =>
    Result.liftPredicate(
      ident,
      (each) => Arr.contains(known, each),
      (each) => `unknown audit: ${each}`,
    );

const rulesOf =
  (known: readonly string[]) =>
  (raw: unknown): ParsedConfig<ReadonlyMap<string, RuleConfig>> =>
    pipe(
      decodeRules(raw),
      Result.map((each) => Rec.toEntries(each ?? {})),
      Result.flatMap((entries) =>
        pipe(
          entries,
          Arr.map(([ident]) => knownRule(known)(ident)),
          Result.all,
          Result.map(() => entries),
        ),
      ),
      Result.flatMap((entries) => Result.all(pipe(entries, Arr.map(ruleEntry)))),
      Result.map((entries) => new Map(entries)),
    );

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

const configOf =
  (rules: ReadonlyMap<string, RuleConfig>) =>
  (ident: string): Option.Option<Mapping> =>
    pipe(
      Option.fromNullishOr(rules.get(ident)),
      Option.flatMap((rule) => rule.config),
    );

const withRules = (rules: ReadonlyMap<string, RuleConfig>): ParsedConfig<Config> => {
  const of = configOf(rules);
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
      rules,
      denyRunners,
      allowGroups,
      ...rest,
    })),
  );
};

export const loadConfig =
  (known: readonly string[]) =>
  (raw: unknown): ParsedConfig<Config> =>
    pipe(rulesOf(known)(raw), Result.flatMap(withRules));
