import { actionlintPlugin } from "@r_masseater/fu4-actionlint-rules/plugin";
import type { Fu4Config, Plugin } from "@r_masseater/fu4-rule-kit/engine";
import { zizmorWith } from "@r_masseater/fu4-zizmor-audits/plugin";
import { Array as Arr, Record as Rec, pipe } from "effect";

import { practicesPlugin } from "#/practices/index.ts";

/** @hime5 fu4-rules.configs.actionlint-options */
interface ActionlintOptions {
  readonly "self-hosted-runner"?: { readonly labels?: readonly string[] };
  readonly "config-variables"?: readonly string[] | null;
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

export const actionlint = (settings: ActionlintOptions = {}): Fu4Config => ({
  ...presetOf("actionlint", actionlintPlugin)(Rec.keys(actionlintPlugin.rules)),
  settings: { actionlint: settings },
});

type ZizmorOptions = Parameters<typeof zizmorWith>[0];

const merged = <Value>(
  records: readonly (Readonly<Record<string, Value>> | undefined)[],
): Readonly<Record<string, Value>> =>
  pipe(
    records,
    Arr.flatMap((record) => Rec.toEntries(record ?? {})),
    Rec.fromEntries,
  );

const layered = (...layers: readonly Fu4Config[]): Fu4Config => ({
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
});

/** @hime5 fu4-rules.configs.reports-unread-files */
const REPORTS_UNREAD_FILES = "syntax-check";

export const zizmor = (settings: ZizmorOptions = {}): Fu4Config => {
  const { plugin, reporting } = zizmorWith(settings);
  return layered(
    presetOf("actionlint", actionlintPlugin)([REPORTS_UNREAD_FILES]),
    presetOf("zizmor", plugin)(reporting),
    { settings: { zizmor: settings } },
  );
};

export const practices = (): Fu4Config =>
  presetOf("practices", practicesPlugin)(Rec.keys(practicesPlugin.rules));

/** @hime5 fu4-rules.configs.recommended-options */
interface RecommendedOptions {
  readonly actionlint?: ActionlintOptions;
  readonly zizmor?: ZizmorOptions;
}

export const recommended = (options: RecommendedOptions = {}): Fu4Config =>
  layered(actionlint(options.actionlint), zizmor(options.zizmor), practices());
