import type { Fu4Config, Plugin } from "@r_masseater/fu4";
import { Array as Arr, Record as Rec, pipe } from "effect";

import { ZIZMOR_CONCERNS, zizmorPlugin } from "#/audit-workflows/index.ts";
import type { Concern, Confidence, Persona, Severity } from "#/audit-workflows/index.ts";
import { practicesPlugin } from "#/check-practices/index.ts";
import { actionlintPlugin } from "#/check-workflows/index.ts";

/** @hime5 fu4-rules.configs.actionlint-options */
export interface ActionlintOptions {
  readonly "self-hosted-runner"?: { readonly labels?: readonly string[] };
  readonly "config-variables"?: readonly string[] | null;
}

/** @hime5 fu4-rules.configs.zizmor-options */
export interface ZizmorOptions {
  readonly concerns?: readonly Concern[];
  readonly persona?: Persona;
  readonly minSeverity?: Severity;
  readonly minConfidence?: Confidence;
  readonly online?: boolean;
  readonly githubHost?: string;
  readonly rules?: Readonly<Record<string, unknown>>;
}

const enabled =
  (name: string) =>
  (rules: readonly string[]): NonNullable<Fu4Config["rules"]> =>
    Rec.fromEntries(
      pipe(
        rules,
        Arr.map((rule): readonly [string, "error"] => [`${name}/${rule}`, "error"]),
      ),
    );

const presetOf =
  (name: string, plugin: Plugin) =>
  (rules: readonly string[]): Fu4Config => ({
    plugins: Rec.singleton(name, plugin),
    rules: enabled(name)(rules),
  });

/** @hime5 fu4-rules.configs.all-concerns */
const ALL_CONCERNS = Rec.keys(ZIZMOR_CONCERNS);

export const actionlint = (settings: ActionlintOptions = {}): Fu4Config => ({
  ...presetOf("actionlint", actionlintPlugin)(Rec.keys(actionlintPlugin.rules)),
  settings: { actionlint: settings },
});

export const zizmor = ({
  concerns = ALL_CONCERNS,
  ...settings
}: ZizmorOptions = {}): Fu4Config => ({
  ...presetOf(
    "zizmor",
    zizmorPlugin,
  )(
    pipe(
      concerns,
      Arr.flatMap((concern) => ZIZMOR_CONCERNS[concern]),
    ),
  ),
  settings: { zizmor: settings },
});

export const practices = (): Fu4Config =>
  presetOf("practices", practicesPlugin)(Rec.keys(practicesPlugin.rules));

/** @hime5 fu4-rules.configs.recommended-options */
export interface RecommendedOptions {
  readonly actionlint?: ActionlintOptions;
  readonly zizmor?: ZizmorOptions;
}

const merged = <Value>(
  records: readonly (Readonly<Record<string, Value>> | undefined)[],
): Readonly<Record<string, Value>> =>
  pipe(
    records,
    Arr.flatMap((record) => Rec.toEntries(record ?? {})),
    Rec.fromEntries,
  );

export const recommended = (options: RecommendedOptions = {}): Fu4Config => {
  const layers = [
    actionlint(options.actionlint),
    zizmor({ online: false, ...options.zizmor }),
    practices(),
  ];
  return {
    plugins: merged(
      pipe(
        layers,
        Arr.map(({ plugins }) => plugins),
      ),
    ),
    rules: merged(
      pipe(
        layers,
        Arr.map(({ rules }) => rules),
      ),
    ),
    settings: merged(
      pipe(
        layers,
        Arr.map(({ settings }) => settings),
      ),
    ),
  };
};
