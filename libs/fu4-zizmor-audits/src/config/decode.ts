import { strictly } from "@r_masseater/fu4-rule-kit/plugin-settings";
import { ACCESS } from "@r_masseater/fu4-zizmor-documents/dependabot";
import type { AllowDeny } from "@r_masseater/fu4-zizmor-documents/dependabot";
import { Array as Arr, Option, Record as Rec, Result, Schema, pipe } from "effect";

import { parsePattern } from "#/uses/index.ts";

import type { Config } from "./model.ts";

export type ParsedConfig<Value> = Result.Result<Value, string>;

/** @hime5 fu4-zizmor-audits.config.mapping */
type Mapping = Readonly<Record<string, unknown>>;

/** @hime5 fu4-zizmor-audits.config.default-cooldown */
const DEFAULT_COOLDOWN = 7;

/** @hime5 fu4-zizmor-audits.config.strings */
const Strings = Schema.Array(Schema.String);

/** @hime5 fu4-zizmor-audits.config.cooldown-days */
const CooldownDays = Schema.Int.check(Schema.isGreaterThanOrEqualTo(DEFAULT_COOLDOWN));

/** @hime5 fu4-zizmor-audits.config.raw-mapping */
const RawMapping = Schema.Record(Schema.String, Schema.Unknown);

/** @hime5 fu4-zizmor-audits.config.raw-rule */
const RawRule = Schema.Struct({ config: RawMapping });

/** @hime5 fu4-zizmor-audits.config.raw-rules */
export const RawRules = Schema.Record(Schema.String, RawRule);

/** @hime5 fu4-zizmor-audits.config.cooldown */
const Cooldown = Schema.Struct({
  days: Schema.optionalKey(CooldownDays),
});

/** @hime5 fu4-zizmor-audits.config.forbidden */
const Forbidden = Schema.Union([
  Schema.Struct({ allow: Strings }),
  Schema.Struct({ deny: Strings }),
]);

/** @hime5 fu4-zizmor-audits.config.runner */
const Runner = Schema.Struct({
  "deny-runners": Schema.optionalKey(Strings),
});

/** @hime5 fu4-zizmor-audits.config.configured-by */
const CONFIGURED_BY = {
  cooldownDays: "dependabot-cooldown",
  forbiddenUses: "forbidden-uses",
  denyRunners: "self-hosted-runner",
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

const runnersOf = settingOf(
  strictly(Runner),
  (): Config["denyRunners"] => new Set(),
)((each) => Result.succeed(new Set(each["deny-runners"])));

const withRules = (rules: typeof RawRules.Type): ParsedConfig<Config> => {
  const of = (ident: string): Option.Option<Mapping> =>
    pipe(
      Rec.get(rules, ident),
      Option.map(({ config }) => config),
    );
  const read = <Value>(
    ident: string,
    setting: (config: Option.Option<Mapping>) => ParsedConfig<Value>,
  ): ParsedConfig<Value> =>
    pipe(
      setting(of(ident)),
      Result.mapError((reason) => `${ident}: ${reason}`),
    );
  return Result.all({
    cooldownDays: read(CONFIGURED_BY.cooldownDays, cooldownOf),
    forbiddenUses: read(CONFIGURED_BY.forbiddenUses, forbiddenOf),
    denyRunners: read(CONFIGURED_BY.denyRunners, runnersOf),
  });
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
