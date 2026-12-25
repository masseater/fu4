import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { zizmorPlugin } from "#/audit-workflows/index.ts";
import type { ZizmorOptions } from "#/audit-workflows/index.ts";
import { practicesPlugin } from "#/check-practices/index.ts";
import { actionlintPlugin } from "#/check-workflows/index.ts";
import type { Fu4Config, Plugin } from "#/fu4.ts";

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

/** @hime5 fu4-rules.configs.asks-for-comments */
const ASKS_FOR_COMMENTS = "undocumented-permissions";

const reportingAudits = (settings: ZizmorOptions): readonly string[] =>
  pipe(
    zizmorPlugin.rules,
    Rec.filter(
      ({ needs = Option.none }, name) =>
        name !== ASKS_FOR_COMMENTS && Option.isNone(needs({ zizmor: settings })),
    ),
    Rec.keys,
  );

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

export const zizmor = (settings: ZizmorOptions = {}): Fu4Config =>
  layered(
    presetOf("actionlint", actionlintPlugin)([REPORTS_UNREAD_FILES]),
    presetOf("zizmor", zizmorPlugin)(reportingAudits(settings)),
    { settings: { zizmor: settings } },
  );

export const practices = (): Fu4Config =>
  presetOf("practices", practicesPlugin)(Rec.keys(practicesPlugin.rules));

/** @hime5 fu4-rules.configs.recommended-options */
interface RecommendedOptions {
  readonly actionlint?: ActionlintOptions;
  readonly zizmor?: ZizmorOptions;
}

export const recommended = (options: RecommendedOptions = {}): Fu4Config =>
  layered(actionlint(options.actionlint), zizmor(options.zizmor), practices());
